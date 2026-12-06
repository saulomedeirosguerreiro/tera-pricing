-- product_filaments: per-color filament usage of a product (index.html Filament entity).
create table product_filaments (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  position integer not null default 0,
  color_hex text not null default '#9AA3B5' check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  model_grams numeric not null default 0 check (model_grams >= 0),
  support_grams numeric not null default 0 check (support_grams >= 0),
  purge_grams numeric not null default 0 check (purge_grams >= 0),
  tower_grams numeric not null default 0 check (tower_grams >= 0),
  price_per_kg numeric check (price_per_kg is null or price_per_kg > 0)
);

comment on table product_filaments is 'index.html Filament entity: grams per color on one slice (model/support scale per unit, purge/tower are fixed per plate).';
comment on column product_filaments.price_per_kg is 'R$/kg. NULL = use the operation profile''s filament_price_kg (index.html bug fixed: price was 0-as-null, now a real NULL).';
comment on column product_filaments.purge_grams is 'g, fixed per plate regardless of how many units share it (not divided by units_in_slice).';
comment on column product_filaments.tower_grams is 'g, fixed per plate regardless of how many units share it (not divided by units_in_slice).';

create index idx_product_filaments_product on product_filaments(product_id);

alter table product_filaments enable row level security;
