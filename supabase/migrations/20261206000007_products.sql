-- products: index.html Product entity. slice_time_raw/prep_time_raw keep the exact text the user
-- types (e.g. "4h53m", "6m16s + 15m37s", matching the sketch's UX); the _minutes columns are
-- GENERATED from them via parse_duration_minutes() so the parsed value can never drift from the
-- raw text it was derived from.
create table products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  operation_profile_id uuid not null references operation_profiles(id) on delete restrict,
  name text not null default 'Novo produto' check (char_length(trim(name)) > 0),
  image_path text,

  units_in_slice numeric not null default 1 check (units_in_slice > 0),            -- un, how many were on the plate when sliced
  max_per_plate numeric check (max_per_plate is null or max_per_plate > 0),         -- un, nullable: NULL = "use units_in_slice" (fixes the 0-as-null bug from index.html)

  slice_time_raw text not null default '0',                                        -- as typed, e.g. "4h53m"
  slice_time_minutes numeric generated always as (parse_duration_minutes(slice_time_raw)) stored,
  prep_time_raw text not null default '0',
  prep_time_minutes numeric generated always as (parse_duration_minutes(prep_time_raw)) stored,

  color_changes integer not null default 0 check (color_changes >= 0),
  post_processing_min numeric not null default 0 check (post_processing_min >= 0), -- min, per unit
  packaging_cost numeric not null default 0 check (packaging_cost >= 0),           -- R$, per unit

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table products is 'index.html Product entity. A product always has an operation_profile (ON DELETE RESTRICT: the app must reassign products to another profile before deleting one, same as btnOpDel in the sketch).';
comment on column products.max_per_plate is 'NULL means "use units_in_slice" — never 0 as a sentinel (index.html bug: Math.round(p.maxPerPlate || b.k)).';

create index idx_products_org on products(organization_id);
create index idx_products_profile on products(operation_profile_id);

create trigger trg_products_updated_at
  before update on products
  for each row
  execute function set_updated_at();

alter table products enable row level security;
