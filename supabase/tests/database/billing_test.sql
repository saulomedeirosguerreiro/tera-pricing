-- Assinatura (20261215000043): access rule for every status, writes blocked with PT402 (HTTP 402)
-- while reads keep working, jobs unaffected, billing columns immune to the app, service_role-only
-- RPCs, webhook idempotency, one trial per company/CNPJ, e-mail queue without duplicates.
-- Rolled back. Run with: supabase test db
begin;

create extension if not exists pgtap;

select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d51001', 'authenticated', 'authenticated', 'owner-bill@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d51002', 'authenticated', 'authenticated', 'operator-bill@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug, doc_cnpj) values
  ('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'Org Bill', 'org-bill-test', '12.345.678/0001-95'),
  ('d6d6d6d6-d6d6-d6d6-d6d6-d6d6d6d60001', 'Org Bill Same CNPJ', 'org-bill-same-test', '12345678000195');
-- created before this transaction (a company created in the same transaction is its own signup)
update organizations set created_at = now() - interval '1 day'
where id in ('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'd6d6d6d6-d6d6-d6d6-d6d6-d6d6d6d60001');

insert into organization_members (organization_id, user_id, role) values
  ('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d51001', 'owner'),
  ('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d51002', 'operator');

-- ---------------------------------------------------------------- the rule
select is(_billing_allows(false, 'none', null), false, 'none: blocked');
select is(_billing_allows(false, 'trialing', null), true, 'trialing: allowed');
select is(_billing_allows(false, 'active', null), true, 'active: allowed');
select is(_billing_allows(false, 'past_due', now() - interval '6 days'), true, 'past_due within 7 days: allowed');
select is(_billing_allows(false, 'past_due', now() - interval '8 days'), false, 'past_due after 7 days: blocked');
select is(_billing_allows(false, 'canceled', null), false, 'canceled: blocked');
select is(_billing_allows(false, 'unpaid', null), false, 'unpaid: blocked');
select is(_billing_allows(false, 'incomplete', null), false, 'incomplete: blocked');
select is(_billing_allows(true, 'canceled', null), true, 'exempt: always allowed');

select is((select subscription_status from organizations where id = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001'), 'none', 'new companies start without a subscription');
select is((select billing_exempt from organizations where id = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001'), false, 'and are not exempt');

-- ---------------------------------------------------------------- blocked company
insert into customers (id, organization_id, name) values ('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d5a001', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'Criado pelo sistema');
select pass('jobs and the service role (no user) still write');

select set_config('request.jwt.claim.sub', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d51001', true);
set local role authenticated;

select throws_ok($$ insert into customers (organization_id, name) values ('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'X') $$,
  'PT402', 'subscription_inactive', 'insert blocked with PT402 (HTTP 402)');
select throws_ok($$ update customers set name = 'Y' where id = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d5a001' $$,
  'PT402', 'subscription_inactive', 'update blocked');
select throws_ok($$ delete from customers where id = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d5a001' $$,
  'PT402', 'subscription_inactive', 'delete blocked');
select throws_ok($$ insert into financial_entries (organization_id, direction, amount, due_date) values ('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'payable', 10, current_date) $$,
  'PT402', 'subscription_inactive', 'finance blocked');
select is((select count(*)::int from customers where organization_id = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001'), 1, 'reads keep working (export)');

select is((billing_status('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001')->>'has_access')::boolean, false, 'status says no access');
select is((billing_status('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001')->>'trial_eligible')::boolean, true, 'and the trial is available');

select throws_ok($$ insert into storage.objects (bucket_id, name) values ('org-assets', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001/products/p.png') $$,
  '42501', null, 'photo uploads blocked');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('org-assets', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001/logo/logo.png') $$,
  'the logo can still be sent (signup)');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('finance-docs', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001/x/doc.pdf') $$,
  '42501', null, 'finance documents blocked');

-- signing up a company seeds its defaults in the same transaction: not blocked
select lives_ok($$ select create_organization_with_owner('Empresa nova', 'empresa-nova-bill-test') $$,
  'a new company can be created (defaults seeded)');
select is((select subscription_status from organizations where slug = 'empresa-nova-bill-test'), 'none', 'and starts without a subscription');

select throws_ok($$ update organizations set subscription_status = 'active' where id = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001' $$,
  '42501', null, 'the app cannot unlock itself');
select throws_ok($$ update organizations set billing_exempt = true where id = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001' $$,
  '42501', null, 'nor make itself exempt');
select lives_ok($$ update organizations set doc_phone = '11 99999-0000' where id = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001' $$,
  'company details can still be edited');

select throws_ok($$ select billing_sync_subscription('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'cus_x', 'sub_x', 'active', 'month', 4990, null, now() + interval '30 days', false) $$,
  '42501', null, 'sync RPCs are service_role only');
select throws_ok($$ select billing_begin_event('evt_x', 'x') $$, '42501', null, 'event RPCs too');
select throws_ok($$ select * from stripe_events $$, '42501', null, 'stripe_events is not readable');
select throws_ok($$ select * from outbound_emails $$, '42501', null, 'nor the e-mail queue');
reset role;

-- ---------------------------------------------------------------- the webhook mirrors a trial
set local role service_role;
select is(billing_begin_event('evt_1', 'checkout.session.completed'), true, 'new event: handle it');
select is(billing_begin_event('evt_1', 'checkout.session.completed'), true, 'received again before finishing: still handle it');
select billing_finish_event('evt_1');
select is(billing_begin_event('evt_1', 'checkout.session.completed'), false, 'processed: skip it');

select billing_set_customer('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'cus_bill');
select is(billing_org_by_customer('cus_bill'), 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001'::uuid, 'customer linked');

select is(
  billing_sync_subscription('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'cus_bill', 'sub_bill', 'trialing', 'year', 39990,
    now() + interval '7 days', now() + interval '7 days', false, 'visa', '4242'),
  'none', 'sync returns the previous status');
reset role;

select is((select subscription_status || '|' || plan_interval || '|' || plan_amount || '|' || had_trial || '|' || card_last4 from organizations where id = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001'),
  'trialing|year|39990|true|4242', 'trial mirrored');
select is((select count(*)::int from trial_registry where cnpj_digits = '12345678000195'), 1, 'the CNPJ used its trial');
select is(_billing_trial_eligible('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001'), false, 'no second trial for the company');
select is(_billing_trial_eligible('d6d6d6d6-d6d6-d6d6-d6d6-d6d6d6d60001'), false, 'nor for another company with the same CNPJ');

select set_config('request.jwt.claim.sub', 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d51002', true);
set local role authenticated;
select lives_ok($$ insert into customers (organization_id, name) values ('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'Cliente no teste') $$, 'trialing: writes allowed');
select is((billing_status('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001')->>'trial_days_left')::int, 7, 'days left');
select is((billing_status('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001')->>'next_charge_amount')::int, 39990, 'next charge: the yearly amount');
reset role;

-- ---------------------------------------------------------------- payment failed: grace, then block
set local role service_role;
select billing_mark_past_due('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001');
reset role;
select isnt((select past_due_since from organizations where id = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001'), null, 'grace starts');
select is(org_has_access('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001'), true, 'within the grace: allowed');

set local app.billing_sync = 'on';
update organizations set past_due_since = now() - interval '8 days' where id = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001';
set local app.billing_sync = 'off';
select is(org_has_access('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001'), false, 'after 7 days: blocked');

set local role service_role;
select billing_sync_subscription('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'cus_bill', 'sub_bill', 'active', 'year', 39990,
  null, now() + interval '1 year', false);
reset role;
select is((select past_due_since from organizations where id = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001'), null, 'paid: grace cleared');
select is((select had_trial from organizations where id = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001'), true, 'had_trial never goes back');

-- canceled at period end keeps access until Stripe ends it
set local role service_role;
select billing_sync_subscription('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'cus_bill', 'sub_bill', 'active', 'year', 39990,
  null, now() + interval '1 year', true);
reset role;
select is(org_has_access('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001'), true, 'cancel at period end: still allowed');
set local role service_role;
select billing_sync_subscription('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'cus_bill', 'sub_bill', 'incomplete_expired', 'year', 39990,
  null, null, false);
reset role;
select is((select subscription_status from organizations where id = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001'), 'canceled', 'Stripe-only statuses map to ours');

-- ---------------------------------------------------------------- e-mail queue
set local role service_role;
select is(billing_enqueue_email('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'welcome', 'welcome:sub_bill', 'Bem-vindo', '<p>oi</p>', 'oi'), true, 'queued');
select is(billing_enqueue_email('d5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001', 'welcome', 'welcome:sub_bill', 'Bem-vindo', '<p>oi</p>', 'oi'), false, 'same key: not queued twice');
reset role;
select is((select recipients from outbound_emails where dedupe_key = 'welcome:sub_bill'), array['owner-bill@test.local'], 'to the owners when the company has no e-mail');

select is(send_outbound_emails(), 0, 'without the Resend key nothing is sent');
select vault.create_secret('re_test', 'resend_api_key');
select is(send_outbound_emails(), 1, 'with it, the queue goes out');
select is(send_outbound_emails(), 0, 'and not twice while waiting for the answer');
insert into net._http_response (id, status_code, content, created)
select request_id, 200, '{}', now() from outbound_emails where dedupe_key = 'welcome:sub_bill';
select send_outbound_emails();
select is((select status from outbound_emails where dedupe_key = 'welcome:sub_bill'), 'sent', 'answer reconciled');

select is(run_billing_jobs(), null, 'billing jobs wait for their Vault settings');
select is((select count(*)::int from cron.job where jobname in ('outbound-emails', 'billing-jobs')), 2, 'both jobs scheduled');

select * from finish();
rollback;
