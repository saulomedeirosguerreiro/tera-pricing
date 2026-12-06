-- quote_items: index.html QuoteItem entity. The *_snapshot columns are written once on INSERT
-- and never updated afterwards — this is what makes a quote's history immutable (the product
-- decision confirmed in Fase 0: no "freeze" feature in the UI, just insert-only snapshots) even
-- though a product's live price keeps changing as its costs are edited later.
create table quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references quotes(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  product_name_snapshot text not null,

  quantity numeric not null check (quantity > 0),
  unit_price_snapshot numeric not null check (unit_price_snapshot >= 0),
  total_snapshot numeric not null check (total_snapshot >= 0),
  is_custom_total boolean not null default false,
  suggested_total_snapshot numeric not null check (suggested_total_snapshot >= 0),
  cost_breakdown_snapshot jsonb not null default '{}'::jsonb,

  created_at timestamptz not null default now()
);

comment on table quote_items is 'index.html QuoteItem entity. product_id is ON DELETE SET NULL plus product_name_snapshot so a quote keeps showing what was actually sold even if the product is deleted later.';
comment on column quote_items.cost_breakdown_snapshot is 'Full Calc.quote() result (material/waste/energy/machine/labor/packaging/failure/taxes/guard/profit) captured at insert time, for audit — never overwritten.';

create index idx_quote_items_quote on quote_items(quote_id);
create index idx_quote_items_product on quote_items(product_id);

alter table quote_items enable row level security;
