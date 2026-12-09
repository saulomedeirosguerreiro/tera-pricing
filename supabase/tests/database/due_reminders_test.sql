-- Lembretes de vencimento (20261211000039): reminders only for open entries due today, no
-- duplicates on repeated runs, one notification per owner/admin, RLS on notifications, the
-- daily summary e-mail (recipients, content, 08:00 gate, Vault key, retries). Rolled back.
-- Run with: supabase test db
begin;

create extension if not exists pgtap;

select * from no_plan();

-- The job looks at every company: move whatever the local database already has due today out of
-- the way, so only this file's data counts (rolled back with everything else).
update financial_entries set due_date = due_date - 3650 where due_date between _due_today() - 1 and _due_today() + 1;
update due_reminders set due_date = due_date - 3650 where due_date between _due_today() - 1 and _due_today() + 1;
update reminder_emails set day = day - 3650 where day between _due_today() - 1 and _due_today() + 1;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c31001', 'authenticated', 'authenticated', 'Owner-Rem@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c31002', 'authenticated', 'authenticated', 'admin-rem@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c31003', 'authenticated', 'authenticated', 'operator-rem@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c41001', 'authenticated', 'authenticated', 'owner-other-rem@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug, doc_email) values
  ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', 'Org Rem', 'org-rem-test', ''),
  ('c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c40001', 'Org Rem Other', 'org-rem-other-test', 'financeiro@outra.test');

insert into organization_members (organization_id, user_id, role) values
  ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c31001', 'owner'),
  ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c31002', 'admin'),
  ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c31003', 'operator'),
  ('c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c40001', 'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c41001', 'owner');

-- Entries: due today (payable with installment, receivable partly paid), paid, cancelled,
-- due tomorrow, and one of the other org due today.
insert into financial_entries (id, organization_id, direction, counterparty_name, description, amount, due_date, installment_number, installment_count, installment_group, status)
values
  ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3e001', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', 'payable', 'Imobiliária <Sol>', 'Aluguel', 1500, _due_today(), 2, 5, gen_random_uuid(), 'open'),
  ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3e002', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', 'receivable', 'Cliente A', null, 1000, _due_today(), null, null, null, 'open'),
  ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3e003', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', 'payable', 'Já paga', null, 80, _due_today(), null, null, null, 'open'),
  ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3e004', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', 'payable', 'Cancelada', null, 90, _due_today(), null, null, null, 'cancelled'),
  ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3e005', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', 'payable', 'Amanhã', null, 70, _due_today() + 1, null, null, null, 'open'),
  ('c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4e001', 'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c40001', 'receivable', 'Outro', null, 50, _due_today(), null, null, null, 'open');

-- partial and full payments go through the finance sync path, as the app's settle does
set local app.finance_sync = 'on';
update financial_entries set paid_amount = 400 where id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3e002';
update financial_entries set paid_amount = 80, settled_on = _due_today() where id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3e003';
set local app.finance_sync = 'off';

-- ---------------------------------------------------------------- generation
select is(generate_due_reminders(), 3, 'reminders for the three open entries due today (two orgs)');
select is(generate_due_reminders(), 0, 'running again creates nothing');
select is((select count(*)::int from due_reminders where organization_id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001'), 2, 'paid, cancelled and not-due-today are left out');

select is((select count(*)::int from notifications where organization_id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001'), 4, 'two reminders × owner and admin');
select is((select count(*)::int from notifications where user_id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c31003'), 0, 'operators get none');
select is((select count(*)::int from notifications where organization_id in ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', 'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c40001')), 5, 'no duplicates after two runs (4 + 1 of the other org)');

select is(
  (select title || ' | ' || body from notifications
   where user_id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c31001' and link like '%e001'),
  'Conta a pagar vence hoje | Imobiliária <Sol> · Aluguel · Parcela 2/5 · R$ 1.500,00',
  'payable notification text');
select is(
  (select title || ' | ' || body || ' | ' || link from notifications
   where user_id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c31001' and link like '%e002'),
  'Conta a receber vence hoje | Cliente A · R$ 600,00 | /finance?tab=entries&entry=c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3e002',
  'receivable notification shows what is still open and links to the entry');

-- moving the due date to another day makes a new reminder on that day, never on the same one
update financial_entries set due_date = _due_today() + 1 where id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3e001';
select is(generate_due_reminders(_due_today() + 1), 2, 'the moved entry and tomorrow''s get reminders tomorrow');
update financial_entries set due_date = _due_today() where id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3e001';
select is(generate_due_reminders(), 0, 'moving it back to today does not repeat today''s reminder');

-- ---------------------------------------------------------------- recipients and content
select is(reminder_email_recipients('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001'), array['owner-rem@test.local'], 'no company e-mail: the owners');
select is(reminder_email_recipients('c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c40001'), array['financeiro@outra.test'], 'the company e-mail when set');
update organizations set doc_email = 'não é e-mail' where id = 'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c40001';
select is(reminder_email_recipients('c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c40001'), array['owner-other-rem@test.local'], 'an invalid company e-mail falls back to the owners');

select is((build_reminder_email('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', _due_today())->>'count')::int, 2, 'summary counts the open entries');
select is(build_reminder_email('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', _due_today())->>'subject', 'Vencimentos de hoje — Org Rem: 2 contas', 'subject');
select ok(build_reminder_email('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', _due_today())->>'html' like '%A receber · R$ 600,00%A pagar · R$ 1.500,00%', 'html has both sections with totals, receivables first');
select ok(build_reminder_email('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', _due_today())->>'html' like '%Imobiliária &lt;Sol&gt;%', 'html escapes names');
select ok(build_reminder_email('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', _due_today())->>'text' like '%- Imobiliária <Sol> · Aluguel · Parcela 2/5 · R$ 1.500,00%', 'plain-text version');

-- ---------------------------------------------------------------- sending
select is(send_due_reminder_emails(null, (_due_today() + time '07:30') at time zone 'America/Sao_Paulo'), 0, 'nothing before 08:00');
select is((select count(*)::int from reminder_emails where day = _due_today()), 0, 'not even a row');

select is(send_due_reminder_emails(null, (_due_today() + time '08:05') at time zone 'America/Sao_Paulo'), 0, 'without the Vault key nothing is requested');
select is(
  (select status || ' | ' || last_error from reminder_emails where organization_id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001'),
  'pending | Chave do Resend (resend_api_key) não configurada no Vault.',
  'it waits for the key');

select vault.create_secret('re_test_key', 'resend_api_key');
select is(send_due_reminder_emails(null, (_due_today() + time '09:05') at time zone 'America/Sao_Paulo'), 2, 'with the key: one request per company');
select is(send_due_reminder_emails(null, (_due_today() + time '10:05') at time zone 'America/Sao_Paulo'), 0, 'not again while the request is pending');
select is(
  (select attempts || ' | ' || entry_count || ' | ' || array_to_string(recipients, ',') from reminder_emails where organization_id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001'),
  '1 | 2 | owner-rem@test.local', 'request recorded');
select isnt((select request_id from reminder_emails where organization_id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001'), null, 'with the pg_net request id');

-- Resend answers: success for one org, error for the other
insert into net._http_response (id, status_code, content, created)
select request_id, case when organization_id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001' then 200 else 422 end, '{"message":"invalid"}', now()
from reminder_emails where day = _due_today();
select reconcile_reminder_emails();
select is((select status from reminder_emails where organization_id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001'), 'sent', '2xx: sent');
select is((select status from reminder_emails where organization_id = 'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c40001'), 'failed', 'error: failed');
select is(send_due_reminder_emails(null, (_due_today() + time '11:05') at time zone 'America/Sao_Paulo'), 1, 'the failed one is retried, the sent one is not');
update reminder_emails set status = 'failed', attempts = 3, request_id = null where organization_id = 'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c40001';
select is(send_due_reminder_emails(null, (_due_today() + time '12:05') at time zone 'America/Sao_Paulo'), 0, 'up to three attempts');

-- ---------------------------------------------------------------- RLS on notifications
select set_config('request.jwt.claim.sub', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c31002', true);
set local role authenticated;

select is((select count(*)::int from notifications), 4, 'the admin sees only their own (today and tomorrow)');
select is((select count(*)::int from due_reminders), 4, 'and the org reminders');
update notifications set read_at = now() where link like '%e002';
select is((select count(*)::int from notifications where read_at is null), 3, 'marks their own as read');
select throws_ok($$ update notifications set title = 'x' $$, '42501', null, 'only read_at can change');
select throws_ok($$ insert into notifications (organization_id, user_id, kind, title) values ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c31002', 'entry_due', 'x') $$, '42501', null, 'cannot create notifications');
select throws_ok($$ select run_due_reminders() $$, '42501', null, 'cannot run the job');
reset role;

select is((select count(*)::int from notifications where user_id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c31001' and read_at is null), 4, 'the owner''s stay unread');

select set_config('request.jwt.claim.sub', 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c31003', true);
set local role authenticated;
select is((select count(*)::int from notifications), 0, 'operator sees none');
select is((select count(*)::int from due_reminders), 0, 'nor the reminders');
reset role;

select set_config('request.jwt.claim.sub', 'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c41001', true);
set local role authenticated;
update notifications set read_at = now();
reset role;
select is((select count(*)::int from notifications where organization_id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c30001' and read_at is not null), 1, 'another org cannot touch them');

select is((select count(*)::int from cron.job where jobname = 'due-reminders' and schedule = '5 * * * *'), 1, 'the hourly job is scheduled');

select * from finish();
rollback;
