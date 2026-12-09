-- Módulo financeiro: contas/caixas, categorias, vendas, títulos (a pagar/receber) e movimentações.
--
-- Additive. Four ideas:
--   * financial_accounts      where the money is. Balance is never typed: opening_balance + in − out.
--   * sales                   the amount closed with the customer. 0..1 order (quotes row).
--   * financial_entries       a promise with amount and due date (receivable/payable). May point
--                             to a sale. Accepts partial payment: paid_amount is the sum of the
--                             transactions that settle it, kept by trigger.
--   * financial_transactions  money that actually moved in/out of an account. The only thing that
--                             changes a balance. May settle an entry and/or point to a sale.
--
-- Everything is owner/admin only (RLS). Operators only read quote_payment_status (a view with the
-- payment situation of an order, no amounts).
--
-- State kept by triggers is protected the same way commission state is: the app's direct writes
-- to it are ignored unless the transaction-local flag app.finance_sync is 'on', and only the
-- SECURITY DEFINER functions below turn it on.

-- 1. accounts --------------------------------------------------------------------------------------
create table financial_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  kind text not null default 'checking' check (kind in ('checking', 'savings', 'cash', 'digital')),
  opening_balance numeric not null default 0,
  color text not null default '#6366f1' check (color ~ '^#[0-9a-fA-F]{6}$'),
  description text,
  is_default boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint financial_accounts_default_is_active check (not is_default or archived_at is null)
);

create index idx_financial_accounts_org on financial_accounts(organization_id);
create unique index idx_financial_accounts_default
  on financial_accounts(organization_id) where is_default;

comment on column financial_accounts.opening_balance is
  'Balance when the account was created. Immutable; the balance is opening_balance + in − out.';

-- One default per organization: picking a new one releases the previous. The opening balance is
-- fixed at creation.
create or replace function _financial_accounts_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'UPDATE' then
    new.opening_balance := old.opening_balance;
    new.organization_id := old.organization_id;
  end if;
  if new.is_default and (tg_op = 'INSERT' or not old.is_default) then
    update financial_accounts set is_default = false
    where organization_id = new.organization_id and is_default and id <> new.id;
  end if;
  return new;
end;
$$;

revoke all on function _financial_accounts_guard() from public, anon, authenticated;

create trigger trg_financial_accounts_guard
  before insert or update on financial_accounts
  for each row execute function _financial_accounts_guard();

create trigger trg_financial_accounts_updated_at
  before update on financial_accounts
  for each row execute function set_updated_at();

-- 2. categories ------------------------------------------------------------------------------------
create table financial_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  direction text not null check (direction in ('in', 'out')),
  color text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  -- 'sales' / 'commission': the categories the system itself files things under.
  system_key text check (system_key in ('sales', 'commission')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_financial_categories_org on financial_categories(organization_id);
create unique index idx_financial_categories_name
  on financial_categories(organization_id, direction, lower(name));
create unique index idx_financial_categories_system
  on financial_categories(organization_id, system_key) where system_key is not null;

create trigger trg_financial_categories_updated_at
  before update on financial_categories
  for each row execute function set_updated_at();

-- 3. sales -----------------------------------------------------------------------------------------
create table sales (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  -- The order this sale came from. Sales of an order are created and kept by trigger (see
  -- 20261209000035); a sale without an order is typed by the user.
  quote_id uuid unique references quotes(id) on delete set null,
  order_number_snapshot text,
  customer_id uuid references customers(id) on delete set null,
  customer_name_snapshot text not null check (char_length(trim(customer_name_snapshot)) > 0),
  seller_id uuid references sellers(id) on delete set null,
  description text,
  total_amount numeric not null check (total_amount >= 0),
  sold_on date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  status text not null default 'active' check (status in ('active', 'cancelled')),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_sales_org on sales(organization_id, sold_on);
create index idx_sales_customer on sales(customer_id);

comment on column sales.total_amount is
  'What was sold. For a sale of an order it follows the order total; what was received is the sum of the in-transactions that point to the sale.';

create or replace function _sales_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_sync boolean := coalesce(current_setting('app.finance_sync', true), '') = 'on';
begin
  if v_sync then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.quote_id is not null then
      raise exception 'the sale of an order is created by the order itself';
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    -- Allowed while the organization itself is being deleted (cascade).
    if old.quote_id is not null
       and exists (select 1 from organizations where id = old.organization_id) then
      raise exception 'the sale of an order cannot be deleted';
    end if;
    return old;
  end if;

  new.organization_id := old.organization_id;
  -- quote_id may only go to null (the order was deleted: ON DELETE SET NULL).
  if new.quote_id is not null and new.quote_id is distinct from old.quote_id then
    new.quote_id := old.quote_id;
  end if;
  if old.quote_id is not null and new.quote_id is not null then
    new.total_amount := old.total_amount;
    new.status := old.status;
    new.order_number_snapshot := old.order_number_snapshot;
  end if;
  return new;
end;
$$;

revoke all on function _sales_guard() from public, anon, authenticated;

create trigger trg_sales_guard
  before insert or update or delete on sales
  for each row execute function _sales_guard();

create trigger trg_sales_updated_at
  before update on sales
  for each row execute function set_updated_at();

-- 4. entries (contas a pagar / a receber) ------------------------------------------------------------
create table financial_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  direction text not null check (direction in ('receivable', 'payable')),
  sale_id uuid references sales(id) on delete cascade,
  customer_id uuid references customers(id) on delete set null,
  seller_id uuid references sellers(id) on delete set null,
  counterparty_name text,
  description text,
  amount numeric not null check (amount > 0),
  paid_amount numeric not null default 0 check (paid_amount >= 0),
  due_date date not null,
  category_id uuid references financial_categories(id) on delete set null,
  -- Expected account; each payment says where the money actually went.
  account_id uuid references financial_accounts(id) on delete set null,
  payment_method text,
  installment_number integer check (installment_number > 0),
  installment_count integer check (installment_count > 0),
  installment_group uuid,
  origin text not null default 'manual' check (origin in ('manual', 'sale', 'commission')),
  -- The order whose seller commission this payable is (origin = 'commission').
  commission_quote_id uuid unique references quotes(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'cancelled')),
  settled_on date,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint financial_entries_paid_within_amount check (paid_amount <= amount),
  constraint financial_entries_cancelled_unpaid check (status = 'open' or paid_amount = 0),
  constraint financial_entries_installment_pair check (
    (installment_number is null) = (installment_count is null)
    and (installment_number is null or installment_number <= installment_count)
  )
);

create index idx_financial_entries_org on financial_entries(organization_id, due_date);
create index idx_financial_entries_sale on financial_entries(sale_id);
create index idx_financial_entries_group on financial_entries(installment_group);

comment on column financial_entries.paid_amount is
  'Sum of the transactions that settle this entry. Maintained by trg_financial_transactions_recalc.';
comment on column financial_entries.settled_on is
  'Date of the payment that completed the entry; null while something is still open.';

create or replace function _financial_entries_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_sync boolean := coalesce(current_setting('app.finance_sync', true), '') = 'on';
begin
  if v_sync then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.origin = 'commission'
       and exists (select 1 from organizations where id = old.organization_id) then
      raise exception 'commission entries are managed by the order';
    end if;
    return old;
  end if;

  if new.sale_id is not null and not exists (
    select 1 from sales where id = new.sale_id and organization_id = new.organization_id
  ) then
    raise exception 'sale not found';
  end if;

  if tg_op = 'INSERT' then
    if new.origin = 'commission' or new.commission_quote_id is not null then
      raise exception 'commission entries are managed by the order';
    end if;
    new.paid_amount := 0;
    new.settled_on := null;
    return new;
  end if;

  new.organization_id := old.organization_id;
  new.origin := old.origin;
  new.paid_amount := old.paid_amount;
  -- commission_quote_id may only go to null (the order was deleted: ON DELETE SET NULL).
  if new.commission_quote_id is not null
     and new.commission_quote_id is distinct from old.commission_quote_id then
    new.commission_quote_id := old.commission_quote_id;
  end if;
  if old.origin = 'commission' then
    -- Only due date, expected account, payment method and notes are the user's to change.
    new.amount := old.amount;
    new.status := old.status;
    new.direction := old.direction;
    new.sale_id := old.sale_id;
    new.seller_id := old.seller_id;
  end if;
  if new.direction is distinct from old.direction and old.paid_amount > 0 then
    raise exception 'an entry with payments cannot change direction';
  end if;
  if new.status = 'cancelled' and new.paid_amount > 0 then
    raise exception 'an entry with payments cannot be cancelled';
  end if;
  if new.amount < new.paid_amount then
    raise exception 'the amount cannot be lower than what was already paid';
  end if;
  -- A new amount may complete or reopen the entry.
  if new.paid_amount > 0 and new.paid_amount >= new.amount then
    new.settled_on := coalesce(
      old.settled_on,
      (select max(occurred_on) from financial_transactions where entry_id = new.id)
    );
  else
    new.settled_on := null;
  end if;
  return new;
end;
$$;

revoke all on function _financial_entries_guard() from public, anon, authenticated;

create trigger trg_financial_entries_guard
  before insert or update or delete on financial_entries
  for each row execute function _financial_entries_guard();

create trigger trg_financial_entries_updated_at
  before update on financial_entries
  for each row execute function set_updated_at();

-- 5. transactions (movimentações) -----------------------------------------------------------------
create table financial_transactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  account_id uuid not null references financial_accounts(id),
  direction text not null check (direction in ('in', 'out')),
  amount numeric not null check (amount > 0),
  occurred_on date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  payment_method text,
  description text,
  category_id uuid references financial_categories(id) on delete set null,
  -- The entry this payment settles (fully or in part).
  entry_id uuid references financial_entries(id),
  sale_id uuid references sales(id),
  customer_id uuid references customers(id) on delete set null,
  counterparty_name text,
  -- Both legs of a transfer between accounts share the same id.
  transfer_id uuid,
  document_number text,
  notes text,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint financial_transactions_transfer_is_plain check (
    transfer_id is null or (entry_id is null and sale_id is null)
  )
);

create index idx_financial_transactions_org on financial_transactions(organization_id, occurred_on);
create index idx_financial_transactions_account on financial_transactions(account_id);
create index idx_financial_transactions_entry on financial_transactions(entry_id);
create index idx_financial_transactions_sale on financial_transactions(sale_id);
create index idx_financial_transactions_transfer on financial_transactions(transfer_id);

create or replace function _financial_transactions_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_account financial_accounts%rowtype;
  v_entry financial_entries%rowtype;
begin
  if tg_op = 'UPDATE' then
    if old.transfer_id is not null then
      raise exception 'transfers cannot be edited';
    end if;
    new.organization_id := old.organization_id;
    new.entry_id := old.entry_id;
    new.transfer_id := old.transfer_id;
  end if;

  select * into v_account from financial_accounts where id = new.account_id;
  if not found or v_account.organization_id <> new.organization_id then
    raise exception 'financial account not found';
  end if;
  if v_account.archived_at is not null
     and (tg_op = 'INSERT' or new.account_id is distinct from old.account_id) then
    raise exception 'financial account is archived';
  end if;

  if new.entry_id is not null then
    select * into v_entry from financial_entries where id = new.entry_id;
    if not found or v_entry.organization_id <> new.organization_id then
      raise exception 'financial entry not found';
    end if;
    if v_entry.status = 'cancelled' then
      raise exception 'a cancelled entry cannot receive payments';
    end if;
    new.direction := case v_entry.direction when 'receivable' then 'in' else 'out' end;
    new.sale_id := v_entry.sale_id;
    new.category_id := coalesce(new.category_id, v_entry.category_id);
    new.customer_id := coalesce(new.customer_id, v_entry.customer_id);
    new.counterparty_name := coalesce(new.counterparty_name, v_entry.counterparty_name);
  elsif new.sale_id is not null and not exists (
    select 1 from sales where id = new.sale_id and organization_id = new.organization_id
  ) then
    raise exception 'sale not found';
  end if;
  return new;
end;
$$;

revoke all on function _financial_transactions_guard() from public, anon, authenticated;

create trigger trg_financial_transactions_guard
  before insert or update on financial_transactions
  for each row execute function _financial_transactions_guard();

create trigger trg_financial_transactions_updated_at
  before update on financial_transactions
  for each row execute function set_updated_at();

-- Recomputes what an entry has received/paid. A fully paid commission entry marks the order's
-- commission as paid, and taking a payment back reopens it — so paying from "Contas a pagar" and
-- from "Comissões" are the same thing.
create or replace function _finance_recalc_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_entry financial_entries%rowtype;
  v_sum numeric;
  v_last date;
  v_prev text := coalesce(current_setting('app.finance_sync', true), '');
begin
  select * into v_entry from financial_entries where id = p_entry_id for update;
  if not found then
    return;
  end if;

  select coalesce(sum(amount), 0), max(occurred_on) into v_sum, v_last
  from financial_transactions where entry_id = p_entry_id;

  if v_sum > v_entry.amount then
    raise exception 'payment exceeds the open amount of the entry';
  end if;

  perform set_config('app.finance_sync', 'on', true);
  update financial_entries set
    paid_amount = v_sum,
    settled_on = case when v_sum >= amount then v_last end
  where id = p_entry_id;
  perform set_config('app.finance_sync', v_prev, true);

  if v_entry.origin = 'commission' and v_entry.commission_quote_id is not null then
    perform set_config('app.commission_payment', 'on', true);
    if v_sum >= v_entry.amount then
      update quotes set
        commission_status = 'paid',
        commission_paid_at = v_last,
        commission_paid_by = auth.uid()
      where id = v_entry.commission_quote_id and commission_status = 'pending';
    else
      update quotes set
        commission_status = 'pending',
        commission_paid_at = null,
        commission_paid_by = null
      where id = v_entry.commission_quote_id and commission_status = 'paid';
    end if;
    perform set_config('app.commission_payment', 'off', true);
  end if;
end;
$$;

revoke all on function _finance_recalc_entry(uuid) from public, anon, authenticated;

create or replace function _financial_transactions_recalc()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op <> 'INSERT' and old.entry_id is not null then
    perform _finance_recalc_entry(old.entry_id);
  end if;
  if tg_op <> 'DELETE' and new.entry_id is not null
     and (tg_op = 'INSERT' or new.entry_id is distinct from old.entry_id
          or new.amount <> old.amount or new.occurred_on <> old.occurred_on) then
    perform _finance_recalc_entry(new.entry_id);
  end if;
  -- Deleting one leg of a transfer deletes the other.
  if tg_op = 'DELETE' and old.transfer_id is not null then
    delete from financial_transactions where transfer_id = old.transfer_id;
  end if;
  return null;
end;
$$;

revoke all on function _financial_transactions_recalc() from public, anon, authenticated;

create trigger trg_financial_transactions_recalc
  after insert or update or delete on financial_transactions
  for each row execute function _financial_transactions_recalc();

-- 6. RLS: owner/admin only -------------------------------------------------------------------------
alter table financial_accounts enable row level security;
alter table financial_categories enable row level security;
alter table sales enable row level security;
alter table financial_entries enable row level security;
alter table financial_transactions enable row level security;

create policy financial_accounts_select on financial_accounts for select
  using (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_accounts_insert on financial_accounts for insert
  with check (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_accounts_update on financial_accounts for update
  using (is_org_member(organization_id, array['owner', 'admin']))
  with check (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_accounts_delete on financial_accounts for delete
  using (is_org_member(organization_id, array['owner', 'admin']));

create policy financial_categories_select on financial_categories for select
  using (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_categories_insert on financial_categories for insert
  with check (is_org_member(organization_id, array['owner', 'admin']) and system_key is null);
create policy financial_categories_update on financial_categories for update
  using (is_org_member(organization_id, array['owner', 'admin']))
  with check (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_categories_delete on financial_categories for delete
  using (is_org_member(organization_id, array['owner', 'admin']) and system_key is null);

create policy sales_select on sales for select
  using (is_org_member(organization_id, array['owner', 'admin']));
create policy sales_insert on sales for insert
  with check (is_org_member(organization_id, array['owner', 'admin']));
create policy sales_update on sales for update
  using (is_org_member(organization_id, array['owner', 'admin']))
  with check (is_org_member(organization_id, array['owner', 'admin']));
create policy sales_delete on sales for delete
  using (is_org_member(organization_id, array['owner', 'admin']));

create policy financial_entries_select on financial_entries for select
  using (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_entries_insert on financial_entries for insert
  with check (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_entries_update on financial_entries for update
  using (is_org_member(organization_id, array['owner', 'admin']))
  with check (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_entries_delete on financial_entries for delete
  using (is_org_member(organization_id, array['owner', 'admin']));

create policy financial_transactions_select on financial_transactions for select
  using (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_transactions_insert on financial_transactions for insert
  with check (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_transactions_update on financial_transactions for update
  using (is_org_member(organization_id, array['owner', 'admin']))
  with check (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_transactions_delete on financial_transactions for delete
  using (is_org_member(organization_id, array['owner', 'admin']));

-- 7. views -----------------------------------------------------------------------------------------
create view financial_account_balances
  with (security_invoker = true)
  as
  select
    a.*,
    a.opening_balance + coalesce((
      select sum(case t.direction when 'in' then t.amount else -t.amount end)
      from financial_transactions t where t.account_id = a.id
    ), 0) as balance
  from financial_accounts a;

create view sale_summaries
  with (security_invoker = true)
  as
  select
    s.*,
    coalesce((
      select sum(t.amount) from financial_transactions t
      where t.sale_id = s.id and t.direction = 'in'
    ), 0) as received_amount,
    coalesce((
      select sum(t.amount) from financial_transactions t
      where t.sale_id = s.id and t.direction = 'out'
    ), 0) as costs_paid_amount,
    coalesce((
      select sum(e.amount - e.paid_amount) from financial_entries e
      where e.sale_id = s.id and e.direction = 'receivable' and e.status = 'open'
    ), 0) as receivable_open_amount,
    coalesce((
      select sum(e.amount - e.paid_amount) from financial_entries e
      where e.sale_id = s.id and e.direction = 'payable' and e.status = 'open'
    ), 0) as payable_open_amount
  from sales s;

-- The payment situation of an order, for any member (operators included): no amounts. Runs with
-- the view owner's rights on purpose (sales is owner/admin only), like quote_item_lines.
create view quote_payment_status
  with (security_barrier = true)
  as
  select
    s.quote_id,
    case
      when r.received >= s.total_amount and s.total_amount > 0 then 'paid'
      when r.received > 0 then 'partial'
      else 'unpaid'
    end as payment_status
  from sales s
  cross join lateral (
    select coalesce(sum(t.amount), 0) as received
    from financial_transactions t
    where t.sale_id = s.id and t.direction = 'in'
  ) r
  where s.quote_id is not null and s.status = 'active' and is_org_member(s.organization_id);

comment on view quote_payment_status is
  'unpaid/partial/paid per order, without amounts, for any org member regardless of role.';

grant select on financial_account_balances to authenticated;
grant select on sale_summaries to authenticated;
grant select on quote_payment_status to authenticated;

-- 8. defaults: every organization starts with one account and the basic categories ------------------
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
    (p_org_id, 'Comissões', 'out', '#f59e0b', 'commission'),
    (p_org_id, 'Matéria-prima', 'out', '#8b5cf6', null),
    (p_org_id, 'Fornecedores', 'out', '#ef4444', null),
    (p_org_id, 'Despesas fixas', 'out', '#64748b', null),
    (p_org_id, 'Impostos e taxas', 'out', '#ec4899', null),
    (p_org_id, 'Outras despesas', 'out', '#94a3b8', null)
  on conflict do nothing;
end;
$$;

revoke all on function _seed_finance_defaults(uuid) from public, anon, authenticated;

create or replace function _organizations_seed_finance()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform _seed_finance_defaults(new.id);
  return null;
end;
$$;

revoke all on function _organizations_seed_finance() from public, anon, authenticated;

create trigger trg_organizations_seed_finance
  after insert on organizations
  for each row execute function _organizations_seed_finance();

select _seed_finance_defaults(id) from organizations;
