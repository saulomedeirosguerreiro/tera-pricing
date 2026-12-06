-- organizations: one row per tenant company. Also holds the fields that were "global settings"
-- in index.html (outside PROFILE_KEYS): company doc data, default modeling rate, B2B quantity
-- tiers and default quote texts. RLS is enabled here but policies are added later, in
-- 20261206000012_rls_policies.sql, once is_org_member() exists.
create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  logo_path text,
  brand_primary_color text not null default '#0A1633' check (brand_primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  brand_accent_color text not null default '#2EE6B0' check (brand_accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  doc_cnpj text not null default '',
  doc_phone text not null default '',
  doc_email text not null default '',
  doc_city text not null default '',
  default_model_rate numeric not null default 80 check (default_model_rate >= 0),
  quantity_tiers text not null default '1, 10, 25, 50, 100, 250',
  default_payment_terms text not null default '50% na confirmação do pedido e 50% na entrega',
  default_delivery_terms text not null default 'Retirada ou frete a combinar',
  default_notes text not null default 'Cores e acabamento conforme amostra aprovada. Pequenas marcas de camada são características da impressão 3D.',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table organizations is 'One row per tenant company (the "empresa" of the multi-tenant SaaS).';
comment on column organizations.logo_path is 'Path inside the org-assets Storage bucket (prefixed by organization_id); Storage bucket itself is created in Fase 2b.';
comment on column organizations.default_model_rate is 'R$/h — default rate for 3D modeling service, used when a quote does not set its own rate (index.html settings.modelRate).';
comment on column organizations.quantity_tiers is 'Comma-separated quantities for the B2B pricing table (index.html settings.tiers), e.g. "1, 10, 25, 50, 100, 250".';

create trigger trg_organizations_updated_at
  before update on organizations
  for each row
  execute function set_updated_at();

alter table organizations enable row level security;
