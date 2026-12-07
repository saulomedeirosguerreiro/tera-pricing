-- Vendedor responsável + base para comissões.
--
-- Additive only; existing quotes/orders keep seller_id/commission_rate null (no retroactive
-- commission):
--   1. sellers: the commercial reps (may or may not have a login). user_id optionally links one to
--      a team member, so a quote created by that member comes pre-filled with them. Same RLS as
--      customers: any member manages them.
--   2. quotes.seller_id/seller_name_snapshot/commission_rate: a quote and the order it becomes are
--      the same row, so converting keeps the seller with no extra code. The snapshot keeps the
--      seller's name in the history even if the seller is renamed or deleted (on delete set null).
--      commission_rate is the % of this sale (5–10) and requires a seller; the R$ value is
--      total × rate, computed client-side like the other totals.
--   3. organizations.default_commission_rate: the starting % for new sales (7%, range 5–10).
-- operation_profiles.commission_pct (a price-formula input) is unrelated and untouched.

-- 1. sellers -------------------------------------------------------------------------------------
create table sellers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  pix_key text,
  email text,
  phone text,
  document text check (document is null or document ~ '^([0-9]{11}|[0-9]{14})$'),
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table sellers is
  'Vendedores (commercial reps). Optional on quotes (quotes.seller_id). user_id optionally links a team member for pre-filling.';
comment on column sellers.document is 'CPF (11 digits) or CNPJ (14 digits), digits only.';

create index idx_sellers_org on sellers(organization_id);
create unique index uq_sellers_org_user on sellers(organization_id, user_id) where user_id is not null;

create trigger trg_sellers_updated_at
  before update on sellers
  for each row execute function set_updated_at();

alter table sellers enable row level security;

create policy sellers_select on sellers for select using (is_org_member(organization_id));
create policy sellers_insert on sellers for insert with check (is_org_member(organization_id));
create policy sellers_update on sellers for update
  using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy sellers_delete on sellers for delete using (is_org_member(organization_id));

-- 2. quotes --------------------------------------------------------------------------------------
alter table quotes
  add column seller_id uuid references sellers(id) on delete set null,
  add column seller_name_snapshot text,
  add column commission_rate numeric,
  add constraint quotes_commission_rate_range check (commission_rate between 5 and 10),
  add constraint quotes_commission_needs_seller check (seller_id is not null or commission_rate is null);

create index idx_quotes_seller on quotes(seller_id);

comment on column quotes.seller_name_snapshot is
  'Seller name at the time it was assigned; kept even if the seller is renamed or deleted.';
comment on column quotes.commission_rate is
  'Seller commission % for this sale (5–10). Null = no seller, no commission. R$ = total × rate.';

-- Deleting a seller sets quotes.seller_id to null; clear the commission with it (no seller = no
-- commission). The name snapshot stays as history.
create or replace function _quotes_clear_commission_without_seller()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if new.seller_id is null then
    new.commission_rate := null;
  end if;
  return new;
end;
$$;

create trigger trg_quotes_clear_commission
  before insert or update of seller_id, commission_rate on quotes
  for each row execute function _quotes_clear_commission_without_seller();

-- 3. organizations -------------------------------------------------------------------------------
alter table organizations
  add column default_commission_rate numeric not null default 7
    check (default_commission_rate between 5 and 10);

comment on column organizations.default_commission_rate is
  'Starting seller commission % for new sales (5–10, default 7). Not applied retroactively.';
