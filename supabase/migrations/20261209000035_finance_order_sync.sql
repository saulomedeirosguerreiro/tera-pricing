-- Módulo financeiro: o pedido gera a venda, e a comissão vira conta a pagar.
--
-- Additive, all by trigger on quotes (a quote and its order are the same row):
--   * order + accepted            -> a sale exists for it (sales.quote_id), total = order total,
--                                    following every change of the order/items;
--   * the order leaves accepted   -> a sale nothing was planned or received for is removed; one
--     (or is deleted)                with money or entries becomes 'cancelled': its unpaid
--                                    receivables are cancelled, partly paid ones shrink to what was
--                                    paid, and the transactions stay (the user records the refund);
--   * accepted again              -> the same sale is active again;
--   * commission pending          -> a payable (origin 'commission') with the commission amount;
--   * commission cancelled / gone -> the payable is removed (or shrinks to what was already paid);
--   * commission paid             -> untouched (frozen, like the commission itself).
-- Paying the payable marks the commission as paid and vice-versa (_finance_recalc_entry, 000033).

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
    );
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

create or replace function _quotes_finance_sync()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'DELETE' then
    perform _finance_sync_quote(old, true);
    return old;
  end if;
  perform _finance_sync_quote(new, false);
  return null;
end;
$$;

revoke all on function _quotes_finance_sync() from public, anon, authenticated;

create trigger trg_quotes_finance_sync
  after insert or update on quotes
  for each row execute function _quotes_finance_sync();

create trigger trg_quotes_finance_release
  before delete on quotes
  for each row execute function _quotes_finance_sync();

-- Item changes recompute the sale total. Orders with a pending commission are already touched by
-- trg_quote_items_commission.
create or replace function _quote_items_touch_sale()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  update quotes q set updated_at = now()
  where q.id = coalesce(new.quote_id, old.quote_id)
    and q.commission_status is distinct from 'pending'
    and exists (select 1 from sales s where s.quote_id = q.id);
  return null;
end;
$$;

revoke all on function _quote_items_touch_sale() from public, anon, authenticated;

create trigger trg_quote_items_sale
  after insert or update or delete on quote_items
  for each row execute function _quote_items_touch_sale();

-- Commission payment now moves money: it settles the commission payable from an account
-- (p_account_id, or the organization's default account). The 2-argument call keeps working.
drop function mark_commissions_paid(uuid[], date);

create or replace function mark_commissions_paid(
  p_quote_ids uuid[],
  p_paid_on date,
  p_account_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_count integer := 0;
  v_row record;
  v_account_id uuid;
begin
  if p_paid_on is null then
    raise exception 'payment date is required';
  end if;
  if exists (
    select 1 from quotes
    where id = any(p_quote_ids) and not _is_org_manager(organization_id)
  ) then
    raise exception 'only owners and admins can pay commissions';
  end if;

  for v_row in
    select q.id, q.organization_id, e.id as entry_id, e.amount - e.paid_amount as remaining
    from quotes q
    left join financial_entries e on e.commission_quote_id = q.id
    where q.id = any(p_quote_ids) and q.commission_status = 'pending'
  loop
    if v_row.entry_id is null or v_row.remaining <= 0 then
      -- Nothing to move (zero commission): only the state changes.
      perform set_config('app.commission_payment', 'on', true);
      update quotes set
        commission_status = 'paid',
        commission_paid_at = p_paid_on,
        commission_paid_by = auth.uid()
      where id = v_row.id;
      perform set_config('app.commission_payment', 'off', true);
    else
      select a.id into v_account_id from financial_accounts a
      where a.organization_id = v_row.organization_id and a.archived_at is null
        and (a.id = p_account_id or (p_account_id is null and a.is_default));
      if v_account_id is null then
        raise exception 'a financial account is required';
      end if;
      -- The recalc trigger marks the commission as paid.
      insert into financial_transactions (
        organization_id, account_id, direction, amount, occurred_on, entry_id, description,
        created_by
      )
      select v_row.organization_id, v_account_id, 'out', v_row.remaining, p_paid_on, e.id,
             e.description, auth.uid()
      from financial_entries e where e.id = v_row.entry_id;
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function undo_commission_payment(p_quote_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_org_id uuid;
begin
  select organization_id into v_org_id from quotes where id = p_quote_id;
  if v_org_id is null or not _is_org_manager(v_org_id) then
    raise exception 'only owners and admins can change commission payments';
  end if;

  -- Taking the payments back reopens the commission (recalc trigger)...
  delete from financial_transactions
  where entry_id in (select id from financial_entries where commission_quote_id = p_quote_id);

  -- ...and commissions paid before the financial module have no payment to take back.
  perform set_config('app.commission_payment', 'on', true);
  update quotes set
    commission_status = 'pending',
    commission_paid_at = null,
    commission_paid_by = null
  where id = p_quote_id and commission_status = 'paid';
  perform set_config('app.commission_payment', 'off', true);
end;
$$;

revoke all on function mark_commissions_paid(uuid[], date, uuid) from public, anon;
grant execute on function mark_commissions_paid(uuid[], date, uuid) to authenticated;

-- Existing data: every accepted order gets its sale, and every pending commission its payable.
-- Commissions already paid get no payable: no money movement is invented for the past.
alter table quotes disable trigger trg_quotes_updated_at;
update quotes set updated_at = updated_at where doc_type = 'order' and status = 'accepted';
alter table quotes enable trigger trg_quotes_updated_at;
