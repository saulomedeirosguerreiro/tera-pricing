-- Assinatura (Stripe): plano único mensal/anual com 7 dias grátis e cobrança automática.
--
-- Stripe is the source of truth; organizations only mirrors it. The mirror is written by the
-- Edge Functions (stripe-webhook, billing-checkout) through the service_role RPCs below; the app
-- can read it but never change it (guard trigger).
--
-- Access rule (org_has_access, mirrored by src/lib/billing/access.ts): exempt, trialing, active,
-- or past_due for up to 7 days. Without access, every write a signed-in user makes to the
-- company's business tables fails with SQLSTATE PT402 (PostgREST answers HTTP 402); reads keep
-- working so the company can export its data. Jobs (pg_cron) and the service role are not
-- affected. Companies that existed before this migration are exempt.
--
-- E-mails go through outbound_emails (one row per dedupe_key, so nothing is sent twice), sent by
-- pg_cron through the Resend API with the same Vault key as the due-date reminders (039).

-- ---------------------------------------------------------------- the mirror on organizations

alter table organizations
  add column stripe_customer_id text unique,
  add column stripe_subscription_id text unique,
  add column subscription_status text not null default 'none'
    check (subscription_status in ('none', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'incomplete')),
  add column plan_interval text check (plan_interval in ('month', 'year')),
  add column plan_amount integer check (plan_amount >= 0),
  add column trial_ends_at timestamptz,
  add column current_period_end timestamptz,
  add column cancel_at_period_end boolean not null default false,
  add column had_trial boolean not null default false,
  add column past_due_since timestamptz,
  add column card_brand text,
  add column card_last4 text,
  add column billing_exempt boolean not null default false;

-- Everyone already using Tera keeps using it, free; remove per company with
-- update organizations set billing_exempt = false where id = '...'.
update organizations set billing_exempt = true;

create or replace function _organizations_billing_guard()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if coalesce(current_setting('app.billing_sync', true), '') = 'on' or auth.uid() is null then
    return new;
  end if;
  if (new.stripe_customer_id, new.stripe_subscription_id, new.subscription_status,
      new.plan_interval, new.plan_amount, new.trial_ends_at, new.current_period_end,
      new.cancel_at_period_end, new.had_trial, new.past_due_since, new.card_brand,
      new.card_last4, new.billing_exempt, new.created_at)
     is distinct from
     (old.stripe_customer_id, old.stripe_subscription_id, old.subscription_status,
      old.plan_interval, old.plan_amount, old.trial_ends_at, old.current_period_end,
      old.cancel_at_period_end, old.had_trial, old.past_due_since, old.card_brand,
      old.card_last4, old.billing_exempt, old.created_at) then
    raise exception 'billing fields are managed by Stripe' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger trg_organizations_billing_guard
  before update on organizations
  for each row execute function _organizations_billing_guard();

-- ---------------------------------------------------------------- bookkeeping tables

create table stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

-- One free trial per CNPJ (digits only), across companies.
create table trial_registry (
  cnpj_digits text primary key check (cnpj_digits ~ '^\d{14}$'),
  organization_id uuid references organizations(id) on delete set null,
  created_at timestamptz not null default now()
);

create table outbound_emails (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references organizations(id) on delete cascade,
  kind text not null,
  dedupe_key text not null unique,
  recipients text[] not null,
  subject text not null,
  html text not null,
  text text not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0,
  request_id bigint,
  requested_at timestamptz,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_outbound_emails_pending on outbound_emails(created_at) where status in ('pending', 'failed');

alter table stripe_events enable row level security;
alter table trial_registry enable row level security;
alter table outbound_emails enable row level security;
-- No policies: only the service role and SECURITY DEFINER functions touch these.
revoke all on stripe_events, trial_registry, outbound_emails from anon, authenticated;

-- ---------------------------------------------------------------- access rule

create or replace function _billing_allows(
  p_exempt boolean, p_status text, p_past_due_since timestamptz, p_now timestamptz default now()
)
returns boolean
language sql
immutable
set search_path = pg_catalog
as $$
  select p_exempt
    or p_status in ('trialing', 'active')
    or (p_status = 'past_due' and coalesce(p_past_due_since, p_now) > p_now - interval '7 days')
$$;

create or replace function org_has_access(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select coalesce(
    (select _billing_allows(billing_exempt, subscription_status, past_due_since)
     from organizations where id = p_organization_id),
    true)  -- a company being deleted (cascade) has no row anymore: let the cascade through
$$;

revoke all on function org_has_access(uuid) from public, anon;
grant execute on function org_has_access(uuid) to authenticated, service_role;

-- Writes by signed-in users need an active subscription. Jobs and the service role
-- (auth.uid() is null) pass.
create or replace function _require_billing_access()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_row record := case when tg_op = 'DELETE' then old else new end;
  v_org uuid;
begin
  if auth.uid() is null then
    return v_row;
  end if;
  if tg_table_name = 'product_filaments' then
    select organization_id into v_org from products where id = v_row.product_id;
  elsif tg_table_name = 'quote_items' then
    select organization_id into v_org from quotes where id = v_row.quote_id;
  else
    v_org := v_row.organization_id;
  end if;
  if v_org is not null and not org_has_access(v_org)
     -- the company's own signup: create_organization_with_owner seeds defaults (finance
     -- categories and accounts, ...) in the same transaction that creates the company
     and not exists (select 1 from organizations where id = v_org and created_at = now()) then
    raise exception 'subscription_inactive'
      using errcode = 'PT402',
            hint = 'A assinatura da empresa não está ativa.';
  end if;
  return v_row;
end;
$$;

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'products', 'product_filaments', 'customers', 'sellers', 'quotes', 'quote_items',
    'operation_profiles', 'invitations', 'financial_accounts', 'financial_categories',
    'financial_entries', 'financial_transactions', 'financial_attachments',
    'financial_recurrences', 'financial_recurrence_skips', 'sales', 'cash_closings',
    'cash_closing_accounts'
  ] loop
    execute format(
      'create trigger trg_%1$s_billing_access before insert or update or delete on %1$I
         for each row execute function _require_billing_access()', v_table);
  end loop;
end;
$$;

-- Uploads too (product/customer/seller photos, finance documents; the logo stays free).
drop policy org_assets_insert on storage.objects;
create policy org_assets_insert on storage.objects
  for insert with check (
    bucket_id = 'org-assets'
    and is_org_member((storage.foldername(name))[1]::uuid)
    and case when (storage.foldername(name))[2] = 'logo'
      -- the logo is branding, not business data: also sent right after signup
      then is_org_member((storage.foldername(name))[1]::uuid, array['owner', 'admin'])
      else org_has_access((storage.foldername(name))[1]::uuid)
    end
  );

drop policy org_assets_update on storage.objects;
create policy org_assets_update on storage.objects
  for update using (
    bucket_id = 'org-assets'
    and is_org_member((storage.foldername(name))[1]::uuid)
  )
  with check (
    bucket_id = 'org-assets'
    and is_org_member((storage.foldername(name))[1]::uuid)
    and case when (storage.foldername(name))[2] = 'logo'
      -- the logo is branding, not business data: also sent right after signup
      then is_org_member((storage.foldername(name))[1]::uuid, array['owner', 'admin'])
      else org_has_access((storage.foldername(name))[1]::uuid)
    end
  );

drop policy finance_docs_insert on storage.objects;
create policy finance_docs_insert on storage.objects
  for insert with check (
    bucket_id = 'finance-docs'
    and is_org_member((storage.foldername(name))[1]::uuid, array['owner', 'admin'])
    and org_has_access((storage.foldername(name))[1]::uuid)
  );

-- ---------------------------------------------------------------- what the app reads

create or replace function _cnpj_digits(p_cnpj text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$ select nullif(regexp_replace(coalesce(p_cnpj, ''), '\D', '', 'g'), '') $$;

create or replace function _billing_trial_eligible(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select not o.had_trial
    and not exists (
      select 1 from trial_registry t
      where t.cnpj_digits = _cnpj_digits(o.doc_cnpj)
        and t.organization_id is distinct from o.id)
  from organizations o where o.id = p_organization_id
$$;

-- GET /billing/status: everything the plan screen, banners and settings need.
create or replace function billing_status(p_organization_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  o organizations;
begin
  if not is_org_member(p_organization_id) then
    raise exception 'not a member of this organization' using errcode = '42501';
  end if;
  select * into o from organizations where id = p_organization_id;
  return jsonb_build_object(
    'status', o.subscription_status,
    'exempt', o.billing_exempt,
    'has_access', _billing_allows(o.billing_exempt, o.subscription_status, o.past_due_since),
    'plan_interval', o.plan_interval,
    'plan_amount', o.plan_amount,
    'trial_ends_at', o.trial_ends_at,
    'trial_days_left', case when o.subscription_status = 'trialing' and o.trial_ends_at is not null
      then greatest(0, ceil(extract(epoch from o.trial_ends_at - now()) / 86400))::int end,
    'current_period_end', o.current_period_end,
    'cancel_at_period_end', o.cancel_at_period_end,
    'next_charge_at', case when o.cancel_at_period_end then null
      when o.subscription_status = 'trialing' then o.trial_ends_at
      when o.subscription_status in ('active', 'past_due') then o.current_period_end end,
    'next_charge_amount', case when o.cancel_at_period_end then null
      when o.subscription_status in ('trialing', 'active', 'past_due') then o.plan_amount end,
    'past_due_since', o.past_due_since,
    'card_brand', o.card_brand,
    'card_last4', o.card_last4,
    'trial_eligible', _billing_trial_eligible(o.id),
    'has_customer', o.stripe_customer_id is not null
  );
end;
$$;

revoke all on function billing_status(uuid) from public, anon;
grant execute on function billing_status(uuid) to authenticated;

-- ---------------------------------------------------------------- service_role RPCs (Edge Functions)

-- Owner/admin of the company? (the functions validate the JWT, then ask this)
create or replace function billing_is_manager(p_organization_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from organization_members
    where organization_id = p_organization_id and user_id = p_user_id and role in ('owner', 'admin'))
$$;

-- What a function needs to know about a company.
create or replace function billing_org(p_organization_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'id', o.id,
    'name', o.name,
    'email', (reminder_email_recipients(o.id))[1],
    'recipients', to_jsonb(reminder_email_recipients(o.id)),
    'stripe_customer_id', o.stripe_customer_id,
    'stripe_subscription_id', o.stripe_subscription_id,
    'status', o.subscription_status,
    'plan_interval', o.plan_interval,
    'plan_amount', o.plan_amount,
    'trial_ends_at', o.trial_ends_at,
    'current_period_end', o.current_period_end,
    'card_last4', o.card_last4,
    'exempt', o.billing_exempt,
    'trial_eligible', _billing_trial_eligible(o.id))
  from organizations o where o.id = p_organization_id
$$;

create or replace function billing_org_by_customer(p_customer_id text)
returns uuid
language sql
stable
security definer
set search_path = pg_catalog, public
as $$ select id from organizations where stripe_customer_id = p_customer_id $$;

create or replace function billing_set_customer(p_organization_id uuid, p_customer_id text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform set_config('app.billing_sync', 'on', true);
  update organizations set stripe_customer_id = p_customer_id where id = p_organization_id;
  perform set_config('app.billing_sync', 'off', true);
end;
$$;

-- Webhook idempotency: true when the event still has to be handled (new, or received before but
-- its handling did not finish), false when it was already processed.
create or replace function billing_begin_event(p_event_id text, p_type text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_processed timestamptz;
begin
  insert into stripe_events (id, type) values (p_event_id, p_type) on conflict (id) do nothing;
  select processed_at into v_processed from stripe_events where id = p_event_id for update;
  return v_processed is null;
end;
$$;

create or replace function billing_finish_event(p_event_id text)
returns void
language sql
security definer
set search_path = pg_catalog, public
as $$ update stripe_events set processed_at = now() where id = p_event_id $$;

-- Mirrors a Stripe subscription onto the company. Returns the previous status.
create or replace function billing_sync_subscription(
  p_organization_id uuid,
  p_customer_id text,
  p_subscription_id text,
  p_status text,
  p_interval text,
  p_amount integer,
  p_trial_ends_at timestamptz,
  p_current_period_end timestamptz,
  p_cancel_at_period_end boolean,
  p_card_brand text default null,
  p_card_last4 text default null
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  o organizations;
  v_status text := case p_status
    when 'incomplete_expired' then 'canceled'
    when 'paused' then 'canceled'
    else p_status end;
  v_cnpj text;
begin
  select * into o from organizations where id = p_organization_id for update;
  if not found then
    raise exception 'organization not found';
  end if;

  perform set_config('app.billing_sync', 'on', true);
  update organizations set
    stripe_customer_id = coalesce(p_customer_id, stripe_customer_id),
    stripe_subscription_id = p_subscription_id,
    subscription_status = v_status,
    plan_interval = p_interval,
    plan_amount = p_amount,
    trial_ends_at = p_trial_ends_at,
    current_period_end = p_current_period_end,
    cancel_at_period_end = coalesce(p_cancel_at_period_end, false),
    had_trial = had_trial or v_status = 'trialing' or p_trial_ends_at is not null,
    past_due_since = case when v_status = 'past_due' then coalesce(past_due_since, now()) end,
    card_brand = coalesce(p_card_brand, card_brand),
    card_last4 = coalesce(p_card_last4, card_last4)
  where id = p_organization_id;
  perform set_config('app.billing_sync', 'off', true);

  v_cnpj := _cnpj_digits(o.doc_cnpj);
  if (v_status = 'trialing' or p_trial_ends_at is not null) and v_cnpj ~ '^\d{14}$' then
    insert into trial_registry (cnpj_digits, organization_id) values (v_cnpj, p_organization_id)
    on conflict (cnpj_digits) do nothing;
  end if;

  return o.subscription_status;
end;
$$;

-- invoice.payment_failed arrives before (or without) the subscription update: start the grace.
create or replace function billing_mark_past_due(p_organization_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform set_config('app.billing_sync', 'on', true);
  update organizations set
    subscription_status = 'past_due',
    past_due_since = coalesce(past_due_since, now())
  where id = p_organization_id and subscription_status in ('active', 'trialing', 'past_due');
  perform set_config('app.billing_sync', 'off', true);
end;
$$;

-- Queues an e-mail once per dedupe key. Recipients default to the company e-mail or the owners.
create or replace function billing_enqueue_email(
  p_organization_id uuid,
  p_kind text,
  p_dedupe_key text,
  p_subject text,
  p_html text,
  p_text text,
  p_recipients text[] default null
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_to text[] := coalesce(p_recipients, reminder_email_recipients(p_organization_id));
  v_id uuid;
begin
  if cardinality(v_to) = 0 then
    return false;
  end if;
  insert into outbound_emails (organization_id, kind, dedupe_key, recipients, subject, html, text)
  values (p_organization_id, p_kind, p_dedupe_key, v_to, p_subject, p_html, p_text)
  on conflict (dedupe_key) do nothing
  returning id into v_id;
  return v_id is not null;
end;
$$;

-- Trials ending in the window, for the second reminder (billing-jobs).
create or replace function billing_trials_ending(p_from timestamptz, p_to timestamptz)
returns setof jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select billing_org(id) from organizations
  where subscription_status = 'trialing' and not cancel_at_period_end
    and trial_ends_at >= p_from and trial_ends_at < p_to
$$;

do $$
declare
  v_fn text;
begin
  foreach v_fn in array array[
    'billing_is_manager(uuid, uuid)', 'billing_org(uuid)', 'billing_org_by_customer(text)',
    'billing_set_customer(uuid, text)', 'billing_begin_event(text, text)',
    'billing_finish_event(text)',
    'billing_sync_subscription(uuid, text, text, text, text, integer, timestamptz, timestamptz, boolean, text, text)',
    'billing_mark_past_due(uuid)',
    'billing_enqueue_email(uuid, text, text, text, text, text, text[])',
    'billing_trials_ending(timestamptz, timestamptz)',
    '_billing_trial_eligible(uuid)', '_require_billing_access()'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', v_fn);
    execute format('grant execute on function %s to service_role', v_fn);
  end loop;
end;
$$;

-- ---------------------------------------------------------------- sending the queued e-mails

create or replace function send_outbound_emails(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_key text := _vault_secret('resend_api_key');
  v_mail outbound_emails;
  v_sent integer := 0;
begin
  -- answers from the previous run
  update outbound_emails m set
    status = case when r.status_code between 200 and 299 then 'sent' else 'failed' end,
    sent_at = case when r.status_code between 200 and 299 then r.created end,
    last_error = case when r.status_code between 200 and 299 then null
      else left(coalesce(r.error_msg, 'HTTP ' || r.status_code || ': ' || r.content), 500) end,
    request_id = case when r.status_code between 200 and 299 then m.request_id end
  from net._http_response r
  where r.id = m.request_id and m.status = 'pending';

  update outbound_emails set status = 'failed', request_id = null, last_error = 'Sem resposta do Resend.'
  where status = 'pending' and request_id is not null and requested_at < p_now - interval '30 minutes'
    and not exists (select 1 from net._http_response r where r.id = outbound_emails.request_id);

  if v_key is null then
    return 0;
  end if;

  for v_mail in
    select * from outbound_emails
    where (status = 'pending' and request_id is null) or (status = 'failed' and attempts < 3)
    order by created_at
    limit 50
    for update skip locked
  loop
    update outbound_emails set
      status = 'pending',
      attempts = attempts + 1,
      requested_at = p_now,
      last_error = null,
      request_id = net.http_post(
        url := 'https://api.resend.com/emails',
        body := jsonb_build_object(
          'from', 'Tera <naoresponda@terahubs.com.br>',
          'to', to_jsonb(v_mail.recipients),
          'subject', v_mail.subject,
          'html', v_mail.html,
          'text', v_mail.text),
        headers := jsonb_build_object(
          'Authorization', 'Bearer ' || v_key,
          'Content-Type', 'application/json'),
        timeout_milliseconds := 10000)
    where id = v_mail.id;
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end;
$$;

-- Daily: calls the billing-jobs function (second trial reminder). Needs 'supabase_url' and
-- 'billing_jobs_secret' in Vault; without them it does nothing.
create or replace function run_billing_jobs()
returns bigint
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_url text := _vault_secret('supabase_url');
  v_secret text := _vault_secret('billing_jobs_secret');
begin
  if v_url is null or v_secret is null then
    return null;
  end if;
  return net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/billing-jobs',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-jobs-secret', v_secret),
    timeout_milliseconds := 30000);
end;
$$;

revoke all on function send_outbound_emails(timestamptz) from public, anon, authenticated;
revoke all on function run_billing_jobs() from public, anon, authenticated;
revoke all on function _billing_allows(boolean, text, timestamptz, timestamptz) from public, anon;
grant execute on function _billing_allows(boolean, text, timestamptz, timestamptz) to authenticated, service_role;

select cron.schedule('outbound-emails', '*/5 * * * *', 'select public.send_outbound_emails()');
-- 12:00 UTC = 09:00 in São Paulo
select cron.schedule('billing-jobs', '0 12 * * *', 'select public.run_billing_jobs()');
