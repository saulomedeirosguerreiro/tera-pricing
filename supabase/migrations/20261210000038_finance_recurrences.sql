-- Recorrência: a template (rent, internet, a monthly fee) that generates ordinary entries.
--
-- Additive. The entries a recurrence generates are plain financial_entries (origin 'recurring'):
-- paying, editing or cancelling one never touches the template. Each generated entry remembers the
-- date the schedule gave it (recurrence_date), so moving its due date does not make it be
-- generated again, and a generated entry the user deletes is remembered as skipped.
--
-- Entries are materialized up to 60 days ahead (and always at least the next one) by
-- generate_recurring_entries, which the app calls when the finance screens open; it is idempotent.
-- Changing the template only reaches future entries still open and unpaid.

create table financial_recurrences (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  direction text not null check (direction in ('receivable', 'payable')),
  customer_id uuid references customers(id) on delete set null,
  counterparty_name text,
  description text not null check (char_length(trim(description)) > 0),
  amount numeric not null check (amount > 0),
  category_id uuid references financial_categories(id) on delete set null,
  account_id uuid references financial_accounts(id) on delete set null,
  payment_method text,
  frequency text not null check (
    frequency in ('weekly', 'biweekly', 'monthly', 'bimonthly', 'quarterly', 'semiannual', 'yearly')
  ),
  -- First due date; it also sets the day of the following ones.
  start_date date not null,
  end_date date,
  max_occurrences integer check (max_occurrences > 0),
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint financial_recurrences_one_end check (end_date is null or max_occurrences is null),
  constraint financial_recurrences_end_after_start check (end_date is null or end_date >= start_date)
);

create index idx_financial_recurrences_org on financial_recurrences(organization_id);

create trigger trg_financial_recurrences_updated_at
  before update on financial_recurrences
  for each row execute function set_updated_at();

-- Occurrences the user deleted on purpose: they are not generated again.
create table financial_recurrence_skips (
  recurrence_id uuid not null references financial_recurrences(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  recurrence_date date not null,
  primary key (recurrence_id, recurrence_date)
);

alter table financial_entries
  add column recurrence_id uuid references financial_recurrences(id) on delete set null,
  add column recurrence_date date;

alter table financial_entries drop constraint financial_entries_origin_check;
alter table financial_entries add constraint financial_entries_origin_check
  check (origin in ('manual', 'sale', 'commission', 'recurring'));

create unique index idx_financial_entries_recurrence
  on financial_entries(recurrence_id, recurrence_date) where recurrence_id is not null;

comment on column financial_entries.recurrence_date is
  'The date the recurrence schedule gave this entry; due_date may be changed afterwards.';

alter table financial_recurrences enable row level security;
alter table financial_recurrence_skips enable row level security;

create policy financial_recurrences_select on financial_recurrences for select
  using (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_recurrences_insert on financial_recurrences for insert
  with check (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_recurrences_update on financial_recurrences for update
  using (is_org_member(organization_id, array['owner', 'admin']))
  with check (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_recurrences_delete on financial_recurrences for delete
  using (is_org_member(organization_id, array['owner', 'admin']));

create policy financial_recurrence_skips_select on financial_recurrence_skips for select
  using (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_recurrence_skips_insert on financial_recurrence_skips for insert
  with check (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_recurrence_skips_delete on financial_recurrence_skips for delete
  using (is_org_member(organization_id, array['owner', 'admin']));

-- The n-th date (0-based) of a schedule. Month steps are counted from the first date, so a
-- recurrence on the 31st falls on the last day of shorter months and returns to the 31st.
create or replace function _recurrence_date(p_start date, p_frequency text, p_n integer)
returns date
language sql
immutable
set search_path = pg_catalog, public
as $$
  select case p_frequency
    when 'weekly' then p_start + 7 * p_n
    when 'biweekly' then p_start + 14 * p_n
    when 'monthly' then (p_start + make_interval(months => p_n))::date
    when 'bimonthly' then (p_start + make_interval(months => 2 * p_n))::date
    when 'quarterly' then (p_start + make_interval(months => 3 * p_n))::date
    when 'semiannual' then (p_start + make_interval(months => 6 * p_n))::date
    else (p_start + make_interval(years => p_n))::date
  end;
$$;

-- Creates the missing entries of one recurrence up to p_until, and always the next one after
-- today. Runs with the caller's rights (RLS: owner/admin). Returns how many entries were created.
create or replace function _recurrence_generate(p_id uuid, p_until date)
returns integer
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  r financial_recurrences%rowtype;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_due date;
  v_n integer := 0;
  v_created integer := 0;
begin
  select * into r from financial_recurrences where id = p_id;
  if not found or not r.active then
    return 0;
  end if;

  loop
    exit when v_n >= 600 or (r.max_occurrences is not null and v_n >= r.max_occurrences);
    v_due := _recurrence_date(r.start_date, r.frequency, v_n);
    exit when r.end_date is not null and v_due > r.end_date;
    -- Past the window: stop, unless nothing after today exists yet.
    exit when v_due > p_until and exists (
      select 1 from financial_entries
      where recurrence_id = r.id and recurrence_date >= v_today and recurrence_date < v_due
    );
    exit when v_due > p_until and exists (
      select 1 from financial_recurrence_skips
      where recurrence_id = r.id and recurrence_date >= v_today and recurrence_date < v_due
    );

    if not exists (
      select 1 from financial_entries where recurrence_id = r.id and recurrence_date = v_due
    ) and not exists (
      select 1 from financial_recurrence_skips where recurrence_id = r.id and recurrence_date = v_due
    ) then
      insert into financial_entries (
        organization_id, direction, customer_id, counterparty_name, description, amount, due_date,
        category_id, account_id, payment_method, origin, recurrence_id, recurrence_date
      ) values (
        r.organization_id, r.direction, r.customer_id, r.counterparty_name, r.description,
        r.amount, v_due, r.category_id, r.account_id, r.payment_method, 'recurring', r.id, v_due
      );
      v_created := v_created + 1;
    end if;

    exit when v_due > p_until;
    v_n := v_n + 1;
  end loop;
  return v_created;
end;
$$;

create or replace function generate_recurring_entries(
  p_organization_id uuid,
  p_until date default null
)
returns integer
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_until date := coalesce(p_until, (now() at time zone 'America/Sao_Paulo')::date + 60);
  v_id uuid;
  v_created integer := 0;
begin
  for v_id in
    select id from financial_recurrences where organization_id = p_organization_id and active
  loop
    v_created := v_created + _recurrence_generate(v_id, v_until);
  end loop;
  return v_created;
end;
$$;

revoke all on function _recurrence_date(date, text, integer) from public, anon;
revoke all on function _recurrence_generate(uuid, date) from public, anon;
revoke all on function generate_recurring_entries(uuid, date) from public, anon;
grant execute on function _recurrence_date(date, text, integer) to authenticated;
grant execute on function _recurrence_generate(uuid, date) to authenticated;
grant execute on function generate_recurring_entries(uuid, date) to authenticated;

-- Future entries of a recurrence that nobody touched with money: the ones a template change
-- may still reach.
create or replace function _recurrence_drop_future(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_prev text := coalesce(current_setting('app.recurrence_sync', true), '');
begin
  perform set_config('app.recurrence_sync', 'on', true);
  delete from financial_entries
  where recurrence_id = p_id
    and status = 'open' and paid_amount = 0
    and recurrence_date >= (now() at time zone 'America/Sao_Paulo')::date;
  perform set_config('app.recurrence_sync', v_prev, true);
end;
$$;

revoke all on function _recurrence_drop_future(uuid) from public, anon;
grant execute on function _recurrence_drop_future(uuid) to authenticated;

create or replace function _financial_recurrences_sync()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if tg_op = 'DELETE' then
    perform _recurrence_drop_future(old.id);
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if not new.active
       or new.frequency is distinct from old.frequency
       or new.start_date is distinct from old.start_date
       or new.end_date is distinct from old.end_date
       or new.max_occurrences is distinct from old.max_occurrences
       or new.direction is distinct from old.direction then
      -- The schedule itself changed (or stopped): the untouched future is rebuilt.
      perform _recurrence_drop_future(new.id);
    else
      update financial_entries set
        customer_id = new.customer_id,
        counterparty_name = new.counterparty_name,
        description = new.description,
        amount = new.amount,
        category_id = new.category_id,
        account_id = new.account_id,
        payment_method = new.payment_method
      where recurrence_id = new.id
        and status = 'open' and paid_amount = 0
        and recurrence_date >= v_today;
    end if;
  end if;

  perform _recurrence_generate(new.id, v_today + 60);
  return new;
end;
$$;

revoke all on function _financial_recurrences_sync() from public, anon, authenticated;

create trigger trg_financial_recurrences_sync
  after insert or update on financial_recurrences
  for each row execute function _financial_recurrences_sync();
create trigger trg_financial_recurrences_release
  before delete on financial_recurrences
  for each row execute function _financial_recurrences_sync();

-- A generated entry the user deletes is not generated again.
create or replace function _financial_entries_recurrence_skip()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if old.recurrence_id is not null and old.recurrence_date is not null
     and coalesce(current_setting('app.recurrence_sync', true), '') <> 'on'
     and exists (select 1 from financial_recurrences where id = old.recurrence_id) then
    insert into financial_recurrence_skips (recurrence_id, organization_id, recurrence_date)
    values (old.recurrence_id, old.organization_id, old.recurrence_date)
    on conflict do nothing;
  end if;
  return old;
end;
$$;

revoke all on function _financial_entries_recurrence_skip() from public, anon, authenticated;

create trigger trg_financial_entries_recurrence_skip
  after delete on financial_entries
  for each row execute function _financial_entries_recurrence_skip();
