-- Lembretes de vencimento: on the day an account (a pagar ou a receber) falls due, every
-- owner/admin gets an in-app notification and the company gets one summary e-mail.
--
-- Additive. Everything runs inside the database: pg_cron calls run_due_reminders() every hour.
-- Each step is idempotent and the unique keys, not the clock, prevent duplicates:
--   due_reminders   one per entry and due date (moving the due date makes a new one; the same
--                   date never repeats);
--   notifications   one per user and reminder, so each person has their own "read";
--   reminder_emails one summary per company and day.
-- The e-mail goes out from 08:00 (America/Sao_Paulo) through the Resend HTTP API via pg_net.
-- The API key lives in Vault ('resend_api_key'); without it the e-mail waits (and is retried every
-- hour) while the in-app notifications keep working. 'app_url' in Vault, optional, adds a button
-- that opens the app.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------- tables

create table due_reminders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  entry_id uuid not null references financial_entries(id) on delete cascade,
  due_date date not null,
  direction text not null check (direction in ('receivable', 'payable')),
  created_at timestamptz not null default now(),
  constraint due_reminders_once unique (entry_id, due_date)
);

create index idx_due_reminders_org_day on due_reminders(organization_id, due_date);

create table reminder_emails (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  day date not null,
  recipients text[] not null default '{}',
  entry_count integer not null default 0,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0,
  request_id bigint,
  requested_at timestamptz,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint reminder_emails_once unique (organization_id, day)
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('entry_due')),
  reminder_id uuid references due_reminders(id) on delete cascade,
  title text not null,
  body text not null default '',
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_once unique (user_id, reminder_id)
);

create index idx_notifications_user on notifications(user_id, organization_id, created_at desc);
create index idx_notifications_unread on notifications(user_id, organization_id) where read_at is null;

-- ---------------------------------------------------------------- access

alter table due_reminders enable row level security;
alter table reminder_emails enable row level security;
alter table notifications enable row level security;

create policy due_reminders_select on due_reminders
  for select using (is_org_member(organization_id, array['owner', 'admin']));

create policy reminder_emails_select on reminder_emails
  for select using (is_org_member(organization_id, array['owner', 'admin']));

-- Each person sees and marks only their own notifications, and only while still a member.
create policy notifications_select on notifications
  for select using (user_id = auth.uid() and is_org_member(organization_id));
create policy notifications_update on notifications
  for update using (user_id = auth.uid() and is_org_member(organization_id))
  with check (user_id = auth.uid());

-- The app only reads, and only flips read_at; everything else is written by the job.
revoke all on due_reminders, reminder_emails, notifications from anon;
revoke insert, update, delete, truncate on due_reminders, reminder_emails from authenticated;
revoke insert, update, delete, truncate on notifications from authenticated;
grant select on due_reminders, reminder_emails, notifications to authenticated;
grant update (read_at) on notifications to authenticated;

-- ---------------------------------------------------------------- helpers

create or replace function _due_today()
returns date
language sql
stable
set search_path = pg_catalog
as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- 1234.5 -> 'R$ 1.234,50' (non-breaking space: the value never wraps away from the R$)
create or replace function _brl(p_value numeric)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select 'R$' || chr(160) || translate(to_char(round(p_value, 2), 'FM999G999G999G990D00'), ',.', '.,')
$$;

create or replace function _html(p_text text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select replace(replace(replace(replace(coalesce(p_text, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;')
$$;

create or replace function _vault_secret(p_name text)
returns text
language sql
stable
security definer
set search_path = pg_catalog
as $$
  select nullif(trim(decrypted_secret), '') from vault.decrypted_secrets where name = p_name limit 1
$$;

-- "Fornecedor · descrição · Parcela 2/5 · R$ 300,00" for an entry still open. Takes plain values
-- (not the row) so PostgREST does not expose it as a computed column of financial_entries.
create or replace function _entry_reminder_line(
  p_counterparty text, p_description text, p_number integer, p_count integer, p_open numeric
)
returns text
language sql
immutable
set search_path = pg_catalog, public
as $$
  select concat_ws(' · ',
    nullif(trim(p_counterparty), ''),
    nullif(trim(p_description), ''),
    case when p_count > 1 then 'Parcela ' || p_number || '/' || p_count end,
    _brl(p_open))
$$;

-- ---------------------------------------------------------------- 1 + 2: reminders and notifications

create or replace function generate_due_reminders(p_day date default null)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_day date := coalesce(p_day, _due_today());
  v_created integer;
begin
  with created as (
    insert into due_reminders (organization_id, entry_id, due_date, direction)
    select e.organization_id, e.id, e.due_date, e.direction
    from financial_entries e
    where e.due_date = v_day and e.status = 'open' and e.paid_amount < e.amount
    on conflict on constraint due_reminders_once do nothing
    returning 1
  )
  select count(*) into v_created from created;

  -- Every reminder of the day reaches every current owner/admin (also those added after the
  -- reminder was created), once.
  insert into notifications (organization_id, user_id, kind, reminder_id, title, body, link)
  select r.organization_id, m.user_id, 'entry_due', r.id,
    case r.direction when 'payable' then 'Conta a pagar vence hoje' else 'Conta a receber vence hoje' end,
    _entry_reminder_line(e.counterparty_name, e.description, e.installment_number,
      e.installment_count, e.amount - e.paid_amount),
    '/finance?tab=entries&entry=' || e.id
  from due_reminders r
  join financial_entries e on e.id = r.entry_id
  join organization_members m on m.organization_id = r.organization_id and m.role in ('owner', 'admin')
  where r.due_date = v_day and e.status = 'open' and e.paid_amount < e.amount
  on conflict on constraint notifications_once do nothing;

  return v_created;
end;
$$;

-- ---------------------------------------------------------------- 3: the daily summary e-mail

-- The company e-mail when it looks like one; otherwise the owners' login e-mails.
create or replace function reminder_email_recipients(p_organization_id uuid)
returns text[]
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_email text;
  v_owners text[];
begin
  select trim(doc_email) into v_email from organizations where id = p_organization_id;
  if v_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return array[lower(v_email)];
  end if;
  select coalesce(array_agg(distinct lower(u.email)) filter (where u.email is not null), '{}')
    into v_owners
  from organization_members m
  join auth.users u on u.id = m.user_id
  where m.organization_id = p_organization_id and m.role = 'owner';
  return v_owners;
end;
$$;

-- The summary of what is still open among the day's reminders: {to, subject, html, text, count}.
-- Builds only; send_due_reminder_emails sends it.
create or replace function build_reminder_email(p_organization_id uuid, p_day date)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_org text;
  v_app text := _vault_secret('app_url');
  v_count integer;
  v_html text := '';
  v_text text := '';
  v_section record;
  v_row financial_entries;
  v_subject text;
  v_date text := to_char(p_day, 'DD/MM/YYYY');
begin
  select name into v_org from organizations where id = p_organization_id;

  select count(*) into v_count
  from due_reminders r join financial_entries e on e.id = r.entry_id
  where r.organization_id = p_organization_id and r.due_date = p_day
    and e.due_date = p_day and e.status = 'open' and e.paid_amount < e.amount;

  for v_section in
    select d.direction, d.label from (values
      ('receivable', 'A receber', 1), ('payable', 'A pagar', 2)) as d(direction, label, ord)
    order by d.ord
  loop
    declare
      v_rows text := '';
      v_lines text := '';
      v_total numeric := 0;
      v_n integer := 0;
    begin
      for v_row in
        select e.*
        from due_reminders r join financial_entries e on e.id = r.entry_id
        where r.organization_id = p_organization_id and r.due_date = p_day
          and e.due_date = p_day and e.status = 'open' and e.paid_amount < e.amount
          and e.direction = v_section.direction
        order by e.amount - e.paid_amount desc, e.counterparty_name
      loop
        v_n := v_n + 1;
        v_total := v_total + (v_row.amount - v_row.paid_amount);
        v_rows := v_rows || format(
          '<tr><td style="padding:8px 0;border-top:1px solid #eef1f6;color:#0a1633">%s<br><span style="color:#5b6577;font-size:13px">%s</span></td>'
          '<td style="padding:8px 0;border-top:1px solid #eef1f6;text-align:right;white-space:nowrap;font-weight:600;color:#0a1633">%s</td></tr>',
          _html(coalesce(nullif(trim(v_row.counterparty_name), ''), nullif(trim(v_row.description), ''), 'Sem favorecido')),
          _html(concat_ws(' · ',
            case when nullif(trim(v_row.counterparty_name), '') is not null then nullif(trim(v_row.description), '') end,
            case when v_row.installment_count > 1
              then 'Parcela ' || v_row.installment_number || '/' || v_row.installment_count end)),
          _brl(v_row.amount - v_row.paid_amount));
        v_lines := v_lines || '- ' || _entry_reminder_line(v_row.counterparty_name, v_row.description,
          v_row.installment_number, v_row.installment_count, v_row.amount - v_row.paid_amount) || E'\n';
      end loop;
      if v_n > 0 then
        v_html := v_html || format(
          '<h2 style="margin:24px 0 4px;font-size:15px;color:#0a1633">%s · %s</h2>'
          '<table role="presentation" width="100%%" style="border-collapse:collapse;font-size:14px">%s</table>',
          v_section.label, _brl(v_total), v_rows);
        v_text := v_text || v_section.label || ' (' || _brl(v_total) || E')\n' || v_lines || E'\n';
      end if;
    end;
  end loop;

  v_subject := format('Vencimentos de hoje — %s: %s %s', v_org, v_count,
    case when v_count = 1 then 'conta' else 'contas' end);

  return jsonb_build_object(
    'to', to_jsonb(reminder_email_recipients(p_organization_id)),
    'count', v_count,
    'subject', v_subject,
    'text', format(E'Contas de %s que vencem hoje (%s):\n\n%s', v_org, v_date, v_text)
      || coalesce('Abrir o financeiro: ' || v_app || '/finance?tab=entries', 'Abra o Tera › Financeiro para registrar os pagamentos.'),
    'html', format(
      '<div style="font-family:Inter,Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0a1633">'
      '<p style="margin:0;color:#5b6577;font-size:13px">%s · %s</p>'
      '<h1 style="margin:4px 0 0;font-size:20px">%s %s hoje</h1>%s%s'
      '<p style="margin:28px 0 0;color:#5b6577;font-size:12px">Lembrete automático do Tera. Contas já pagas ou canceladas não aparecem aqui.</p></div>',
      _html(v_org), v_date, v_count, case when v_count = 1 then 'conta vence' else 'contas vencem' end,
      v_html,
      case when v_app is null
        then '<p style="margin:24px 0 0;font-size:14px">Abra o Tera › Financeiro para registrar os pagamentos.</p>'
        else format('<p style="margin:24px 0 0"><a href="%s/finance?tab=entries" style="display:inline-block;background:#0a1633;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:10px">Abrir o financeiro</a></p>', _html(v_app))
      end)
  );
end;
$$;

-- One summary per company and day, from 08:00. Retries a failed send up to 3 times; waits (and
-- retries every hour) while the Resend key is not in Vault.
create or replace function send_due_reminder_emails(p_day date default null, p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_day date := coalesce(p_day, _due_today());
  v_key text := _vault_secret('resend_api_key');
  v_org uuid;
  v_mail reminder_emails;
  v_doc jsonb;
  v_to text[];
  v_requested integer := 0;
begin
  if extract(hour from p_now at time zone 'America/Sao_Paulo') < 8 then
    return 0;
  end if;

  for v_org in select distinct organization_id from due_reminders where due_date = v_day loop
    insert into reminder_emails (organization_id, day) values (v_org, v_day)
    on conflict on constraint reminder_emails_once do nothing;
    select * into v_mail from reminder_emails where organization_id = v_org and day = v_day for update;

    continue when v_mail.status in ('sent', 'skipped')
      or (v_mail.status = 'pending' and v_mail.request_id is not null)
      or (v_mail.status = 'failed' and v_mail.attempts >= 3);

    v_doc := build_reminder_email(v_org, v_day);
    v_to := array(select jsonb_array_elements_text(v_doc->'to'));

    if (v_doc->>'count')::integer = 0 then
      update reminder_emails set status = 'skipped', last_error = 'Nenhuma conta em aberto na hora do envio.'
      where id = v_mail.id;
    elsif cardinality(v_to) = 0 then
      update reminder_emails set status = 'skipped', last_error = 'Empresa sem e-mail e sem proprietário com e-mail.'
      where id = v_mail.id;
    elsif v_key is null then
      update reminder_emails set recipients = v_to, entry_count = (v_doc->>'count')::integer,
        last_error = 'Chave do Resend (resend_api_key) não configurada no Vault.'
      where id = v_mail.id;
    else
      update reminder_emails set
        recipients = v_to,
        entry_count = (v_doc->>'count')::integer,
        status = 'pending',
        attempts = attempts + 1,
        requested_at = p_now,
        last_error = null,
        request_id = net.http_post(
          url := 'https://api.resend.com/emails',
          body := jsonb_build_object(
            'from', 'Tera <naoresponda@terahubs.com.br>',
            'to', v_doc->'to',
            'subject', v_doc->>'subject',
            'html', v_doc->>'html',
            'text', v_doc->>'text'),
          headers := jsonb_build_object(
            'Authorization', 'Bearer ' || v_key,
            'Content-Type', 'application/json'),
          timeout_milliseconds := 10000)
      where id = v_mail.id;
      v_requested := v_requested + 1;
    end if;
  end loop;
  return v_requested;
end;
$$;

-- ---------------------------------------------------------------- 4: what Resend answered

create or replace function reconcile_reminder_emails(p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  update reminder_emails m set
    status = case when r.status_code between 200 and 299 then 'sent' else 'failed' end,
    sent_at = case when r.status_code between 200 and 299 then r.created end,
    last_error = case when r.status_code between 200 and 299 then null
      else left(coalesce(r.error_msg, 'HTTP ' || r.status_code || ': ' || r.content), 500) end,
    request_id = case when r.status_code between 200 and 299 then m.request_id end
  from net._http_response r
  where r.id = m.request_id and m.status = 'pending';

  -- No answer after 30 minutes (pg_net keeps answers for a few hours): try again.
  update reminder_emails set status = 'failed', request_id = null, last_error = 'Sem resposta do Resend.'
  where status = 'pending' and request_id is not null and requested_at < p_now - interval '30 minutes'
    and not exists (select 1 from net._http_response r where r.id = reminder_emails.request_id);

  -- A failed one goes again on the next run (send_due_reminder_emails), up to 3 attempts.
  update reminder_emails set request_id = null where status = 'failed';
end;
$$;

create or replace function run_due_reminders()
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform reconcile_reminder_emails();
  perform generate_due_reminders();
  perform send_due_reminder_emails();
end;
$$;

revoke all on function _vault_secret(text) from public, anon, authenticated;
revoke all on function _entry_reminder_line(text, text, integer, integer, numeric) from public, anon, authenticated;
revoke all on function generate_due_reminders(date) from public, anon, authenticated;
revoke all on function reminder_email_recipients(uuid) from public, anon, authenticated;
revoke all on function build_reminder_email(uuid, date) from public, anon, authenticated;
revoke all on function send_due_reminder_emails(date, timestamptz) from public, anon, authenticated;
revoke all on function reconcile_reminder_emails(timestamptz) from public, anon, authenticated;
revoke all on function run_due_reminders() from public, anon, authenticated;

-- Every hour at :05. Scheduling under the same name replaces the job.
select cron.schedule('due-reminders', '5 * * * *', 'select public.run_due_reminders()');
