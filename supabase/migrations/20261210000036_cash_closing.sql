-- Fechamento de caixa: one closing per organization and day, covering every account.
--
-- Additive. A closed day is immutable: no transaction dated on it can be created, changed or
-- deleted (that includes settling an entry, transfers and paying a commission) until an
-- owner/admin reopens it, giving a reason. The closing keeps a snapshot per account (opening
-- balance, in, out, expected balance) and, optionally, the balance the user actually counted.
--
-- Days close in order, so the opening balance of a day is always backed by closed days. Reopening
-- a day therefore reopens every closed day after it.
--
-- The closing tables are only written by close_cash_day / reopen_cash_day (SECURITY DEFINER, with
-- their own owner/admin check): there are no insert/update/delete policies.

-- 1. tables ----------------------------------------------------------------------------------------
create table cash_closings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  closing_date date not null,
  status text not null default 'closed' check (status in ('closed', 'reopened')),
  -- Day totals leave transfers out (they net to zero across accounts).
  total_in numeric not null default 0,
  total_out numeric not null default 0,
  transaction_count integer not null default 0,
  notes text,
  closed_by uuid references auth.users(id) on delete set null,
  closed_at timestamptz not null default now(),
  reopened_by uuid references auth.users(id) on delete set null,
  reopened_at timestamptz,
  reopen_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, closing_date)
);

create table cash_closing_accounts (
  id uuid primary key default gen_random_uuid(),
  closing_id uuid not null references cash_closings(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  account_id uuid references financial_accounts(id) on delete set null,
  account_name text not null,
  opening_balance numeric not null,
  -- Per account, transfers count: they do move the account's balance.
  total_in numeric not null default 0,
  total_out numeric not null default 0,
  expected_balance numeric not null,
  counted_balance numeric,
  difference numeric generated always as (counted_balance - expected_balance) stored,
  note text
);

create index idx_cash_closing_accounts_closing on cash_closing_accounts(closing_id);

create trigger trg_cash_closings_updated_at
  before update on cash_closings
  for each row execute function set_updated_at();

alter table cash_closings enable row level security;
alter table cash_closing_accounts enable row level security;

create policy cash_closings_select on cash_closings for select
  using (is_org_member(organization_id, array['owner', 'admin']));
create policy cash_closing_accounts_select on cash_closing_accounts for select
  using (is_org_member(organization_id, array['owner', 'admin']));

-- 2. a closed day does not move ----------------------------------------------------------------------
create or replace function _cash_day_is_closed(p_org_id uuid, p_day date)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from cash_closings
    where organization_id = p_org_id and closing_date = p_day and status = 'closed'
  );
$$;

revoke all on function _cash_day_is_closed(uuid, date) from public, anon, authenticated;

create or replace function _cash_day_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_day date;
begin
  if tg_op <> 'INSERT' and _cash_day_is_closed(old.organization_id, old.occurred_on) then
    -- Allowed while the organization itself is being deleted (cascade).
    if exists (select 1 from organizations where id = old.organization_id) then
      v_day := old.occurred_on;
    end if;
  end if;
  if v_day is null and tg_op <> 'DELETE'
     and _cash_day_is_closed(new.organization_id, new.occurred_on) then
    v_day := new.occurred_on;
  end if;
  if v_day is not null then
    raise exception 'cash day % is closed', to_char(v_day, 'DD/MM/YYYY');
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function _cash_day_guard() from public, anon, authenticated;

create trigger trg_financial_transactions_cash_day
  before insert or update or delete on financial_transactions
  for each row execute function _cash_day_guard();

-- 3. one row per day with movement or with a closing ------------------------------------------------
create view cash_day_summaries
  with (security_invoker = true)
  as
  with days as (
    select
      organization_id,
      occurred_on as day,
      coalesce(sum(amount) filter (where direction = 'in' and transfer_id is null), 0) as total_in,
      coalesce(sum(amount) filter (where direction = 'out' and transfer_id is null), 0) as total_out,
      count(*)::int as transaction_count
    from financial_transactions
    group by organization_id, occurred_on
  )
  select
    coalesce(d.organization_id, c.organization_id) as organization_id,
    coalesce(d.day, c.closing_date) as day,
    coalesce(d.total_in, 0) as total_in,
    coalesce(d.total_out, 0) as total_out,
    coalesce(d.transaction_count, 0) as transaction_count,
    case
      when c.status = 'closed' then 'closed'
      when coalesce(d.day, c.closing_date) >= (now() at time zone 'America/Sao_Paulo')::date
        then 'in_progress'
      else 'pending'
    end as status,
    c.id as closing_id,
    c.closed_at,
    c.notes,
    c.reopened_at,
    c.reopen_reason
  from days d
  full join cash_closings c
    on c.organization_id = d.organization_id and c.closing_date = d.day;

grant select on cash_day_summaries to authenticated;

-- 4. close / reopen ----------------------------------------------------------------------------------
create or replace function _cash_close_one(
  p_org_id uuid,
  p_date date,
  p_counts jsonb,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_id uuid;
  v_in numeric;
  v_out numeric;
  v_count integer;
begin
  select
    coalesce(sum(amount) filter (where direction = 'in' and transfer_id is null), 0),
    coalesce(sum(amount) filter (where direction = 'out' and transfer_id is null), 0),
    count(*)
  into v_in, v_out, v_count
  from financial_transactions
  where organization_id = p_org_id and occurred_on = p_date;

  insert into cash_closings as c (
    organization_id, closing_date, status, total_in, total_out, transaction_count, notes,
    closed_by, closed_at
  ) values (
    p_org_id, p_date, 'closed', v_in, v_out, v_count, nullif(trim(p_notes), ''), auth.uid(), now()
  )
  on conflict (organization_id, closing_date) do update set
    status = 'closed',
    total_in = excluded.total_in,
    total_out = excluded.total_out,
    transaction_count = excluded.transaction_count,
    notes = excluded.notes,
    closed_by = excluded.closed_by,
    closed_at = excluded.closed_at
  returning c.id into v_id;

  delete from cash_closing_accounts where closing_id = v_id;

  insert into cash_closing_accounts (
    closing_id, organization_id, account_id, account_name, opening_balance, total_in, total_out,
    expected_balance, counted_balance, note
  )
  select
    v_id, p_org_id, a.id, a.name,
    a.opening_balance + m.before,
    m.day_in, m.day_out,
    a.opening_balance + m.before + m.day_in - m.day_out,
    (k.item ->> 'counted_balance')::numeric,
    nullif(trim(k.item ->> 'note'), '')
  from financial_accounts a
  cross join lateral (
    select
      coalesce(sum(case t.direction when 'in' then t.amount else -t.amount end)
               filter (where t.occurred_on < p_date), 0) as before,
      coalesce(sum(t.amount) filter (where t.occurred_on = p_date and t.direction = 'in'), 0) as day_in,
      coalesce(sum(t.amount) filter (where t.occurred_on = p_date and t.direction = 'out'), 0) as day_out,
      count(*) filter (where t.occurred_on <= p_date) as moves
    from financial_transactions t
    where t.account_id = a.id
  ) m
  left join lateral (
    select item from jsonb_array_elements(coalesce(p_counts, '[]'::jsonb)) item
    where (item ->> 'account_id')::uuid = a.id
    limit 1
  ) k on true
  where a.organization_id = p_org_id
    -- Accounts that existed on that day: created by then, or already with movement.
    and ((a.created_at at time zone 'America/Sao_Paulo')::date <= p_date or m.moves > 0)
    and (a.archived_at is null or m.moves > 0);

  if exists (
    select 1 from cash_closing_accounts
    where closing_id = v_id and difference <> 0 and note is null
  ) and nullif(trim(p_notes), '') is null then
    raise exception 'a note is required when the counted balance differs';
  end if;

  return v_id;
end;
$$;

revoke all on function _cash_close_one(uuid, date, jsonb, text) from public, anon, authenticated;

-- p_counts: [{ "account_id": uuid, "counted_balance": number, "note": text }] (all optional).
-- p_close_earlier: also closes, without counting, the earlier days still pending.
create or replace function close_cash_day(
  p_organization_id uuid,
  p_date date,
  p_counts jsonb default '[]'::jsonb,
  p_notes text default null,
  p_close_earlier boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_day date;
begin
  if not is_org_member(p_organization_id, array['owner', 'admin']) then
    raise exception 'not allowed to close the cash day';
  end if;
  if p_date is null or p_date > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'cannot close a future day';
  end if;
  if _cash_day_is_closed(p_organization_id, p_date) then
    raise exception 'cash day is already closed';
  end if;

  for v_day in
    select day from cash_day_summaries
    where organization_id = p_organization_id and day < p_date and status <> 'closed'
    order by day
  loop
    if not p_close_earlier then
      raise exception 'there are earlier days pending closing';
    end if;
    perform _cash_close_one(p_organization_id, v_day, '[]'::jsonb, null);
  end loop;

  return _cash_close_one(p_organization_id, p_date, p_counts, p_notes);
end;
$$;

-- Reopens the day and every closed day after it (their opening balances depend on it).
-- Returns how many days were reopened.
create or replace function reopen_cash_day(
  p_organization_id uuid,
  p_date date,
  p_reason text
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_count integer;
begin
  if not is_org_member(p_organization_id, array['owner', 'admin']) then
    raise exception 'not allowed to close the cash day';
  end if;
  if nullif(trim(p_reason), '') is null then
    raise exception 'a reason is required to reopen the cash day';
  end if;
  if not _cash_day_is_closed(p_organization_id, p_date) then
    raise exception 'cash day is not closed';
  end if;

  update cash_closings set
    status = 'reopened',
    reopened_by = auth.uid(),
    reopened_at = now(),
    reopen_reason = trim(p_reason)
  where organization_id = p_organization_id and closing_date >= p_date and status = 'closed';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function close_cash_day(uuid, date, jsonb, text, boolean) from public, anon;
revoke all on function reopen_cash_day(uuid, date, text) from public, anon;
grant execute on function close_cash_day(uuid, date, jsonb, text, boolean) to authenticated;
grant execute on function reopen_cash_day(uuid, date, text) to authenticated;

-- 5. "Ajuste de caixa": where a counted difference is filed ------------------------------------------
alter table financial_categories drop constraint financial_categories_system_key_check;
alter table financial_categories add constraint financial_categories_system_key_check
  check (system_key in ('sales', 'commission', 'adjustment_in', 'adjustment_out'));

create or replace function _seed_finance_defaults(p_org_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if not exists (select 1 from financial_accounts where organization_id = p_org_id) then
    insert into financial_accounts (organization_id, name, kind, is_default)
    values (p_org_id, 'Caixa Principal', 'cash', true);
  end if;

  insert into financial_categories (organization_id, name, direction, color, system_key) values
    (p_org_id, 'Vendas', 'in', '#10b981', 'sales'),
    (p_org_id, 'Outras receitas', 'in', '#0ea5e9', null),
    (p_org_id, 'Ajuste de caixa', 'in', '#14b8a6', 'adjustment_in'),
    (p_org_id, 'Comissões', 'out', '#f59e0b', 'commission'),
    (p_org_id, 'Matéria-prima', 'out', '#8b5cf6', null),
    (p_org_id, 'Fornecedores', 'out', '#ef4444', null),
    (p_org_id, 'Despesas fixas', 'out', '#64748b', null),
    (p_org_id, 'Impostos e taxas', 'out', '#ec4899', null),
    (p_org_id, 'Outras despesas', 'out', '#94a3b8', null),
    (p_org_id, 'Ajuste de caixa', 'out', '#f97316', 'adjustment_out')
  on conflict do nothing;
end;
$$;

revoke all on function _seed_finance_defaults(uuid) from public, anon, authenticated;

select _seed_finance_defaults(id) from organizations;
