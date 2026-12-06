-- customers: NEW requirement added during the Fase 1 review, not part of the original
-- index.html sketch (which only had free-text client_name/client_contact typed directly on the
-- quote). Documented as a deliberate extension in docs/01-banco-de-dados.md section "Extensão
-- pedida durante a Fase 1".
--
-- A customer is a lightweight record ("nome obrigatório; o resto pode vir depois"): a single
-- nullable `contact` free-text field (phone/email/contact person all in one, matching the
-- simplicity of the original quote's client_contact field) plus an optional photo/logo path in
-- the same org-assets Storage bucket used for product photos (path convention:
-- organization_id/customers/<customer_id>.<ext>; bucket itself is created in Fase 2b).
create table customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  contact text,
  image_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table customers is 'Lightweight customer record, linkable from quotes.customer_id. Added during Fase 1 review per explicit user request — not present in the original index.html sketch.';
comment on column customers.contact is 'Free-text phone/email/contact-person, same simplicity as the original quotes.client_contact field.';
comment on column customers.image_path is 'Path inside the org-assets Storage bucket (organization_id/customers/<id>.<ext>); bucket + policies created in Fase 2b.';

create index idx_customers_org on customers(organization_id);

create trigger trg_customers_updated_at
  before update on customers
  for each row
  execute function set_updated_at();

alter table customers enable row level security;

-- quotes: replace the free-standing client_name with a customer link + an immutable snapshot of
-- the customer's name at the time the quote was created (same pattern already used for
-- quote_items: a quote's PDF/history must never change just because a customer was later
-- renamed or deleted). client_contact stays as free text on the quote itself, since the contact
-- for one specific order can differ from the customer's default contact.
alter table quotes
  add column customer_id uuid references customers(id) on delete set null,
  add column client_name_snapshot text;

update quotes set client_name_snapshot = client_name where client_name_snapshot is null;

alter table quotes
  alter column client_name_snapshot set not null,
  drop column client_name;

comment on column quotes.customer_id is 'ON DELETE SET NULL: the quote keeps its history even if the customer record is later deleted.';
comment on column quotes.client_name_snapshot is 'Customer name copied at quote-creation time; never updated afterwards, so renaming/deleting the customer later does not rewrite past quotes.';

create index idx_quotes_customer on quotes(customer_id);
