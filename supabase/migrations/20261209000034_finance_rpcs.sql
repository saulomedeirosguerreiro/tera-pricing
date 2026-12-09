-- Módulo financeiro: operações que precisam ser atômicas.
--
--   create_installments()  N entries (parcelas) at once, optionally already paid.
--   create_transfer()      both legs of a transfer between accounts.
--
-- Both are SECURITY INVOKER: every row they write goes through the tables' RLS (owner/admin only),
-- so there is no separate permission check to keep in sync. A single payment needs no function:
-- it is one insert in financial_transactions with entry_id, and undoing it is deleting that row.

-- p_header: { organization_id, direction, sale_id?, customer_id?, seller_id?, counterparty_name?,
--             description?, category_id? }
-- p_rows:   [{ amount, due_date, account_id?, payment_method?, paid?, paid_on? }, ...]
-- Returns the installment_group shared by the entries.
create or replace function create_installments(p_header jsonb, p_rows jsonb)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_org_id uuid := (p_header ->> 'organization_id')::uuid;
  v_direction text := p_header ->> 'direction';
  v_sale sales%rowtype;
  v_category_id uuid := nullif(p_header ->> 'category_id', '')::uuid;
  v_customer_id uuid := nullif(p_header ->> 'customer_id', '')::uuid;
  v_counterparty text := nullif(trim(p_header ->> 'counterparty_name'), '');
  v_count integer := coalesce(jsonb_array_length(p_rows), 0);
  v_group uuid := gen_random_uuid();
  v_row jsonb;
  v_index integer := 0;
  v_entry_id uuid;
  v_account_id uuid;
begin
  if v_count = 0 then
    raise exception 'at least one installment is required';
  end if;
  if v_direction not in ('receivable', 'payable') then
    raise exception 'invalid entry direction';
  end if;

  if nullif(p_header ->> 'sale_id', '') is not null then
    select * into v_sale from sales
    where id = (p_header ->> 'sale_id')::uuid and organization_id = v_org_id;
    if not found then
      raise exception 'sale not found';
    end if;
    if v_sale.status = 'cancelled' then
      raise exception 'the sale is cancelled';
    end if;
    if v_direction = 'receivable' then
      v_customer_id := coalesce(v_customer_id, v_sale.customer_id);
      v_counterparty := coalesce(v_counterparty, v_sale.customer_name_snapshot);
      v_category_id := coalesce(v_category_id, (
        select id from financial_categories
        where organization_id = v_org_id and system_key = 'sales'
      ));
    end if;
  end if;

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_index := v_index + 1;
    v_account_id := nullif(v_row ->> 'account_id', '')::uuid;

    insert into financial_entries (
      organization_id, direction, sale_id, customer_id, seller_id, counterparty_name, description,
      amount, due_date, category_id, account_id, payment_method,
      installment_number, installment_count, installment_group, origin
    ) values (
      v_org_id, v_direction, v_sale.id, v_customer_id,
      nullif(p_header ->> 'seller_id', '')::uuid, v_counterparty,
      nullif(trim(p_header ->> 'description'), ''),
      (v_row ->> 'amount')::numeric, (v_row ->> 'due_date')::date, v_category_id, v_account_id,
      nullif(v_row ->> 'payment_method', ''),
      case when v_count > 1 then v_index end, case when v_count > 1 then v_count end,
      case when v_count > 1 then v_group end,
      case when v_sale.id is not null and v_direction = 'receivable' then 'sale' else 'manual' end
    )
    returning id into v_entry_id;

    if coalesce((v_row ->> 'paid')::boolean, false) then
      if v_account_id is null then
        raise exception 'a financial account is required';
      end if;
      insert into financial_transactions (
        organization_id, account_id, direction, amount, occurred_on, payment_method, description,
        entry_id
      ) values (
        v_org_id, v_account_id, case v_direction when 'receivable' then 'in' else 'out' end,
        (v_row ->> 'amount')::numeric,
        coalesce(nullif(v_row ->> 'paid_on', '')::date, (v_row ->> 'due_date')::date),
        nullif(v_row ->> 'payment_method', ''), nullif(trim(p_header ->> 'description'), ''),
        v_entry_id
      );
    end if;
  end loop;

  return v_group;
end;
$$;

create or replace function create_transfer(
  p_from_account_id uuid,
  p_to_account_id uuid,
  p_amount numeric,
  p_date date,
  p_note text default null
)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_from financial_accounts%rowtype;
  v_to financial_accounts%rowtype;
  v_transfer uuid := gen_random_uuid();
begin
  if p_from_account_id = p_to_account_id then
    raise exception 'transfer needs two different accounts';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'transfer amount must be positive';
  end if;
  -- RLS applies: accounts of another organization are simply not found.
  select * into v_from from financial_accounts where id = p_from_account_id;
  select * into v_to from financial_accounts where id = p_to_account_id;
  if v_from.id is null or v_to.id is null or v_from.organization_id <> v_to.organization_id then
    raise exception 'financial account not found';
  end if;

  insert into financial_transactions (
    organization_id, account_id, direction, amount, occurred_on, description, notes, transfer_id
  ) values
    (v_from.organization_id, v_from.id, 'out', p_amount, p_date,
     'Transferência para ' || v_to.name, nullif(trim(p_note), ''), v_transfer),
    (v_from.organization_id, v_to.id, 'in', p_amount, p_date,
     'Transferência de ' || v_from.name, nullif(trim(p_note), ''), v_transfer);

  return v_transfer;
end;
$$;

revoke all on function create_installments(jsonb, jsonb) from public, anon;
revoke all on function create_transfer(uuid, uuid, numeric, date, text) from public, anon;
grant execute on function create_installments(jsonb, jsonb) to authenticated;
grant execute on function create_transfer(uuid, uuid, numeric, date, text) to authenticated;
