-- Per-org, per-year counter for quote/order numbers (index.html quoteNo(): "YYYY-NNN"). A plain
-- MAX(sequence_number)+1 would race under concurrent inserts; this table + upsert gives an atomic
-- "next value" instead.
create table organization_quote_counters (
  organization_id uuid not null references organizations(id) on delete cascade,
  sequence_year integer not null,
  last_number integer not null default 0,
  primary key (organization_id, sequence_year)
);

comment on table organization_quote_counters is 'Atomic per-org, per-year counter backing quotes.sequence_number (avoids MAX()+1 races).';

-- No policies: only next_quote_number() (SECURITY DEFINER) touches this table, so it stays
-- locked to every client role, including via the PostgREST API.
alter table organization_quote_counters enable row level security;

create or replace function next_quote_number(p_org_id uuid, p_year integer)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_number integer;
begin
  insert into organization_quote_counters (organization_id, sequence_year, last_number)
  values (p_org_id, p_year, 1)
  on conflict (organization_id, sequence_year)
    do update set last_number = organization_quote_counters.last_number + 1
  returning last_number into v_number;
  return v_number;
end;
$$;

-- quotes: index.html Quote/Order entity, now a real history instead of a single "current
-- document" (product decision confirmed in Fase 0). status is app-managed; draft is the only
-- status the app is expected to still recalculate freely.
create table quotes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  sequence_year integer,
  sequence_number integer,

  doc_type text not null default 'quote' check (doc_type in ('quote', 'order')),
  status text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'rejected', 'expired')),

  client_name text not null default '',
  client_contact text not null default '',
  validity_days integer not null default 15 check (validity_days >= 0),
  payment_terms text not null default '',
  delivery_terms text not null default '',
  notes text not null default '',
  show_images boolean not null default true,

  modeling_on boolean not null default false,
  modeling_mode text not null default 'hours' check (modeling_mode in ('hours', 'fixed')),
  modeling_hours numeric not null default 0 check (modeling_hours >= 0),
  modeling_rate numeric check (modeling_rate is null or modeling_rate > 0), -- NULL = use organizations.default_model_rate (0-as-null bug fixed)
  modeling_fixed numeric not null default 0 check (modeling_fixed >= 0),
  modeling_days numeric not null default 0 check (modeling_days >= 0),
  modeling_desc text not null default '',

  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (organization_id, sequence_year, sequence_number)
);

comment on table quotes is 'index.html Quote/Order entity (orçamento/pedido), now a persisted history per organization.';
comment on column quotes.created_by is 'ON DELETE SET NULL: a quote stays in the organization''s history even if the collaborator who made it is later removed.';

create index idx_quotes_org on quotes(organization_id);

create trigger trg_quotes_updated_at
  before update on quotes
  for each row
  execute function set_updated_at();

create or replace function assign_quote_number()
returns trigger
language plpgsql
as $$
begin
  if new.sequence_number is null then
    new.sequence_year := coalesce(new.sequence_year, extract(year from now())::integer);
    new.sequence_number := next_quote_number(new.organization_id, new.sequence_year);
  end if;
  return new;
end;
$$;

create trigger trg_quotes_assign_number
  before insert on quotes
  for each row
  execute function assign_quote_number();

alter table quotes enable row level security;
