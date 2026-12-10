-- Frete do orçamento/pedido. Até aqui o frete só existia no texto livre de entrega ("Retirada ou
-- frete a combinar"): não dava para dizer que era grátis nem cobrá-lo no pedido.
--
-- Additive:
--   1. quotes.freight_mode: 'tbd' (a combinar, o padrão: nada muda nos documentos existentes),
--      'free' (grátis, vira uma vantagem no PDF) ou 'charged' (com valor);
--      quotes.freight_value: o valor em R$, só existe em 'charged'.
--   2. _quote_freight(): quanto de frete entra no total (0 fora de 'charged').
--   3. _finance_sync_quote(): a venda passa a valer total do pedido + frete.
--
-- _quote_total() não muda de propósito: continua sendo itens + modelagem − desconto. O frete é
-- repasse de custo, então fica fora do desconto percentual e da base da comissão
-- (_quotes_commission usa _quote_total). Total cobrado = _quote_total + _quote_freight.
-- As policies de RLS de quotes já cobrem as colunas.

alter table quotes
  add column freight_mode text not null default 'tbd'
    constraint quotes_freight_mode_check check (freight_mode in ('tbd', 'free', 'charged')),
  add column freight_value numeric
    constraint quotes_freight_value_check check (freight_value is null or freight_value >= 0),
  add constraint quotes_freight_pair_check
    check ((freight_mode = 'charged') = (freight_value is not null));

comment on column quotes.freight_mode is
  'Frete: tbd = a combinar, free = grátis, charged = cobrado (freight_value).';
comment on column quotes.freight_value is
  'Valor do frete em R$. Só existe com freight_mode = charged; soma no total depois do desconto e não entra na comissão.';

create function _quote_freight(p_mode text, p_value numeric)
returns numeric
language sql
immutable
set search_path = pg_catalog, public
as $$
  select case when p_mode = 'charged' then coalesce(p_value, 0) else 0 end;
$$;

revoke all on function _quote_freight(text, numeric) from public, anon, authenticated;

-- Same as 20261209000035, with the freight added to the sale total.
create or replace function _finance_sync_quote(q quotes, p_released boolean)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_prev text := coalesce(current_setting('app.finance_sync', true), '');
  v_is_sale boolean := not p_released and q.doc_type = 'order' and q.status = 'accepted';
  v_number text := q.sequence_year || '-' || lpad(q.sequence_number::text, 3, '0');
  v_sale sales%rowtype;
  v_entry financial_entries%rowtype;
  v_total numeric;
begin
  perform set_config('app.finance_sync', 'on', true);

  -- sale ------------------------------------------------------------------------------------------
  select * into v_sale from sales where quote_id = q.id;

  if v_is_sale then
    v_total := _quote_total(
      q.id, q.organization_id, q.modeling_on, q.modeling_mode, q.modeling_hours,
      q.modeling_rate, q.modeling_fixed, q.discount_kind, q.discount_value
    ) + _quote_freight(q.freight_mode, q.freight_value);
    if v_sale.id is null then
      insert into sales (
        organization_id, quote_id, order_number_snapshot, customer_id, customer_name_snapshot,
        seller_id, total_amount, sold_on, created_by
      ) values (
        q.organization_id, q.id, v_number, q.customer_id, q.client_name_snapshot, q.seller_id,
        v_total, (coalesce(q.sold_at, q.updated_at, now()) at time zone 'America/Sao_Paulo')::date,
        auth.uid()
      )
      returning * into v_sale;
    else
      update sales set
        total_amount = v_total,
        order_number_snapshot = v_number,
        customer_id = q.customer_id,
        customer_name_snapshot = q.client_name_snapshot,
        seller_id = q.seller_id,
        status = 'active'
      where id = v_sale.id
        and (total_amount, order_number_snapshot, customer_id, customer_name_snapshot, seller_id, status)
          is distinct from (v_total, v_number, q.customer_id, q.client_name_snapshot, q.seller_id, 'active');
    end if;
  elsif v_sale.id is not null and v_sale.status = 'active' then
    if not exists (select 1 from financial_transactions where sale_id = v_sale.id)
       and not exists (
         select 1 from financial_entries where sale_id = v_sale.id and origin <> 'commission'
       ) then
      delete from sales where id = v_sale.id;
      v_sale := null;
    else
      update sales set status = 'cancelled' where id = v_sale.id;
      update financial_entries set status = 'cancelled'
      where sale_id = v_sale.id and origin = 'sale' and status = 'open' and paid_amount = 0;
      update financial_entries e set
        amount = e.paid_amount,
        settled_on = (select max(t.occurred_on) from financial_transactions t where t.entry_id = e.id)
      where e.sale_id = v_sale.id and e.origin = 'sale' and e.status = 'open'
        and e.paid_amount > 0 and e.paid_amount < e.amount;
    end if;
  end if;

  -- commission payable ----------------------------------------------------------------------------
  select * into v_entry from financial_entries where commission_quote_id = q.id;

  if not p_released and q.commission_status = 'pending' and coalesce(q.commission_amount, 0) > 0 then
    if v_entry.id is null then
      insert into financial_entries (
        organization_id, direction, sale_id, seller_id, counterparty_name, description, amount,
        due_date, category_id, origin, commission_quote_id, created_by
      ) values (
        q.organization_id, 'payable', v_sale.id, q.seller_id, q.seller_name_snapshot,
        'Comissão do pedido ' || v_number, q.commission_amount,
        (coalesce(q.sold_at, now()) at time zone 'America/Sao_Paulo')::date,
        (select id from financial_categories
         where organization_id = q.organization_id and system_key = 'commission'),
        'commission', q.id, auth.uid()
      );
    else
      update financial_entries set
        amount = greatest(q.commission_amount, paid_amount),
        sale_id = v_sale.id,
        seller_id = q.seller_id,
        counterparty_name = q.seller_name_snapshot
      where id = v_entry.id
        and (amount, sale_id, seller_id, counterparty_name)
          is distinct from (greatest(q.commission_amount, paid_amount), v_sale.id, q.seller_id, q.seller_name_snapshot);
    end if;
  elsif not p_released and q.commission_status = 'paid' then
    null; -- frozen
  elsif v_entry.id is not null then
    if v_entry.paid_amount = 0 then
      delete from financial_entries where id = v_entry.id;
    elsif v_entry.paid_amount < v_entry.amount then
      update financial_entries e set
        amount = e.paid_amount,
        settled_on = (select max(t.occurred_on) from financial_transactions t where t.entry_id = e.id)
      where e.id = v_entry.id;
    end if;
  end if;

  perform set_config('app.finance_sync', v_prev, true);
end;
$$;

revoke all on function _finance_sync_quote(quotes, boolean) from public, anon, authenticated;
