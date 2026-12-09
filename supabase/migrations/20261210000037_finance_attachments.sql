-- Comprovantes: files attached to an entry (conta a pagar/receber) or to a transaction.
--
-- Additive. The files live in a private bucket of their own (org-assets is public read, which a
-- receipt must not be); the app reads them through short-lived signed URLs. Owner/admin only,
-- like the rest of the finance module. Object path: <org_id>/<entry|transaction>/<id>/<file>.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'finance-docs', 'finance-docs', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy finance_docs_select on storage.objects
  for select using (
    bucket_id = 'finance-docs'
    and is_org_member((storage.foldername(name))[1]::uuid, array['owner', 'admin'])
  );
create policy finance_docs_insert on storage.objects
  for insert with check (
    bucket_id = 'finance-docs'
    and is_org_member((storage.foldername(name))[1]::uuid, array['owner', 'admin'])
  );
create policy finance_docs_delete on storage.objects
  for delete using (
    bucket_id = 'finance-docs'
    and is_org_member((storage.foldername(name))[1]::uuid, array['owner', 'admin'])
  );

create table financial_attachments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  entry_id uuid references financial_entries(id) on delete cascade,
  transaction_id uuid references financial_transactions(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(trim(file_name)) > 0),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  uploaded_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint financial_attachments_one_owner check (num_nonnulls(entry_id, transaction_id) = 1)
);

create index idx_financial_attachments_org on financial_attachments(organization_id);
create index idx_financial_attachments_entry on financial_attachments(entry_id);
create index idx_financial_attachments_transaction on financial_attachments(transaction_id);

-- The attachment belongs to the organization of what it is attached to, and its file sits under
-- that organization's folder. A receipt of a closed day can be added, not removed.
create or replace function _financial_attachments_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_org uuid;
  v_day date;
begin
  if tg_op = 'DELETE' then
    -- No transaction found = it is being deleted itself (cascade), which the day guard already allowed.
    select occurred_on into v_day from financial_transactions where id = old.transaction_id;
    if v_day is not null and _cash_day_is_closed(old.organization_id, v_day) then
      raise exception 'cash day % is closed', to_char(v_day, 'DD/MM/YYYY');
    end if;
    return old;
  end if;

  if new.entry_id is not null then
    select organization_id into v_org from financial_entries where id = new.entry_id;
  else
    select organization_id into v_org from financial_transactions where id = new.transaction_id;
  end if;
  if v_org is null or v_org <> new.organization_id then
    raise exception 'attachment target not found';
  end if;
  if new.storage_path not like new.organization_id::text || '/%' then
    raise exception 'attachment path does not belong to the organization';
  end if;
  return new;
end;
$$;

revoke all on function _financial_attachments_guard() from public, anon, authenticated;

create trigger trg_financial_attachments_guard
  before insert or delete on financial_attachments
  for each row execute function _financial_attachments_guard();

alter table financial_attachments enable row level security;

create policy financial_attachments_select on financial_attachments for select
  using (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_attachments_insert on financial_attachments for insert
  with check (is_org_member(organization_id, array['owner', 'admin']));
create policy financial_attachments_delete on financial_attachments for delete
  using (is_org_member(organization_id, array['owner', 'admin']));
