-- operation_profiles: "modelos de operação" — reusable cost profiles (index.html PROFILE_KEYS).
-- Defaults below mirror DEFAULT_SETTINGS from index.html:332-345 (Nov/2026 market estimates).
create table operation_profiles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null default 'Padrão' check (char_length(trim(name)) > 0),

  filament_price_kg numeric not null default 120 check (filament_price_kg > 0),      -- R$/kg, default filament price
  kwh_price numeric not null default 0.95 check (kwh_price >= 0),                    -- R$/kWh
  printer_watts numeric not null default 120 check (printer_watts >= 0),             -- W, average consumption

  printer_price numeric not null default 8000 check (printer_price >= 0),            -- R$
  printer_life_hours numeric not null default 6000 check (printer_life_hours > 0),   -- h
  maintenance_hour numeric not null default 0.40 check (maintenance_hour >= 0),      -- R$/h
  swap_seconds numeric not null default 55 check (swap_seconds >= 0),                -- s per color change
  machines integer not null default 1 check (machines >= 1),
  hours_per_day numeric not null default 20 check (hours_per_day > 0),               -- h

  labor_rate_hour numeric not null default 30 check (labor_rate_hour >= 0),          -- R$/h
  plate_setup_min numeric not null default 10 check (plate_setup_min >= 0),          -- min
  order_setup_min numeric not null default 30 check (order_setup_min >= 0),          -- min
  fail_rate_pct numeric not null default 0 check (fail_rate_pct >= 0 and fail_rate_pct <= 100), -- %; calc engine clamps to <=90 at use time

  price_mode text not null default 'cascade' check (price_mode in ('cascade', 'margin')),
  guard_pct numeric not null default 35 check (guard_pct >= 0),                      -- %, over unit cost
  profit_pct numeric not null default 100 check (profit_pct >= 0),                   -- %, over cost-with-guard (cascade mode)
  tax_on_top text not null default 'no' check (tax_on_top in ('yes', 'no')),
  margin_pct numeric not null default 35 check (margin_pct >= 0),                    -- %, over sale price (margin mode)

  tax_pct numeric not null default 6 check (tax_pct >= 0),                           -- %
  fees_pct numeric not null default 0 check (fees_pct >= 0),                         -- %
  commission_pct numeric not null default 0 check (commission_pct >= 0),             -- %
  round_step numeric not null default 0.10 check (round_step >= 0),                  -- R$, round price up to multiples of this
  reseller_markup numeric not null default 2 check (reseller_markup > 0),            -- ×, suggested B2B resale price

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table operation_profiles is '"Modelos de operação" — cost/margin profiles reused across products (index.html PROFILE_KEYS). Readable only by owner/admin; see operation_profile_options view for the name-only list operators need.';

create index idx_operation_profiles_org on operation_profiles(organization_id);

create trigger trg_operation_profiles_updated_at
  before update on operation_profiles
  for each row
  execute function set_updated_at();

alter table operation_profiles enable row level security;

-- Resolves a conflict found while reviewing the Fase 0 ER: an "operator" must be able to pick
-- which operation profile a product uses (the dropdown in the Produto screen), but per the
-- confirmed product decision they must never see cost/margin fields. This security_barrier view
-- exposes only id/organization_id/name, filtered by membership (any role) rather than by the
-- owner/admin-only table RLS. It runs with the view owner's privileges against the base table
-- (Postgres default for views), so the table's stricter RLS is not in the way; the WHERE clause
-- below is what actually gates visibility for this narrow projection.
create view operation_profile_options
  with (security_barrier = true)
  as
  select id, organization_id, name
  from operation_profiles
  where is_org_member(organization_id);

comment on view operation_profile_options is 'Name-only, cost-free projection of operation_profiles so operators can populate the profile selector without reading margin/cost fields.';

grant select on operation_profile_options to authenticated;
