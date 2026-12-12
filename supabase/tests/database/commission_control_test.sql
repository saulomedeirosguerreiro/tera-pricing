-- Controle de comissões (20261207000024): when a commission exists, recomputation, cancelled
-- orders, frozen payments, owner/admin-only payment and org isolation. Uses a quick order so the
-- totals are exact. Self-contained, rolled back at the end.
-- Run with: supabase test db
begin;

create extension if not exists pgtap;

select plan(26);

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

-- ---------------------------------------------------------------- fixtures (as postgres)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'abababab-abab-abab-abab-abababab1001', 'authenticated', 'authenticated', 'owner-com@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'abababab-abab-abab-abab-abababab1002', 'authenticated', 'authenticated', 'operator-com@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'cdcdcdcd-cdcd-cdcd-cdcd-cdcdcdcd1001', 'authenticated', 'authenticated', 'owner-other-com@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug, default_commission_rate) values
  ('abababab-abab-abab-abab-abababab0001', 'Org Com', 'org-com-test', 6),
  ('cdcdcdcd-cdcd-cdcd-cdcd-cdcdcdcd0001', 'Org Com Other', 'org-com-other-test', 7);

insert into organization_members (organization_id, user_id, role) values
  ('abababab-abab-abab-abab-abababab0001', 'abababab-abab-abab-abab-abababab1001', 'owner'),
  ('abababab-abab-abab-abab-abababab0001', 'abababab-abab-abab-abab-abababab1002', 'operator'),
  ('cdcdcdcd-cdcd-cdcd-cdcd-cdcdcdcd0001', 'cdcdcdcd-cdcd-cdcd-cdcd-cdcdcdcd1001', 'owner');

insert into sellers (id, organization_id, name, default_commission_rate) values
  ('abababab-abab-abab-abab-abababab2001', 'abababab-abab-abab-abab-abababab0001', 'Ana', 8);

-- Order with seller at 10%; quote (not order) also accepted with seller.
insert into quotes (id, organization_id, client_name_snapshot, is_quick, doc_type, seller_id, commission_rate) values
  ('abababab-abab-abab-abab-abababab4001', 'abababab-abab-abab-abab-abababab0001', 'Cliente', true, 'order', 'abababab-abab-abab-abab-abababab2001', 10),
  ('abababab-abab-abab-abab-abababab4002', 'abababab-abab-abab-abab-abababab0001', 'Cliente', true, 'quote', 'abababab-abab-abab-abab-abababab2001', 10);

create temp view _o as select * from quotes where id = 'abababab-abab-abab-abab-abababab4001';
grant select on _o to authenticated;

-- ================================================================== operator
select set_config('request.jwt.claim.sub', 'abababab-abab-abab-abab-abababab1002', true);
set local role authenticated;

select add_quick_quote_item('abababab-abab-abab-abab-abababab4001', 'Vaso', 100, 2); -- 200
select add_quick_quote_item('abababab-abab-abab-abab-abababab4002', 'Vaso', 100, 2);

select is((select commission_status from _o), null, 'draft order has no commission');

update quotes set status = 'accepted' where id = 'abababab-abab-abab-abab-abababab4002';
select is(
  (select commission_status from quotes where id = 'abababab-abab-abab-abab-abababab4002'), null,
  'an accepted QUOTE never generates commission'
);

update quotes set status = 'accepted' where id = 'abababab-abab-abab-abab-abababab4001';
select is((select commission_status from _o), 'pending', 'accepted order with seller -> pending');
select is((select commission_base from _o), 200::numeric, 'base = order total');
select is((select commission_amount from _o), 20.00::numeric, '10% of 200 = 20,00');
select ok((select sold_at is not null from _o), 'sold_at is set when accepted');

select add_quick_quote_item('abababab-abab-abab-abab-abababab4001', 'Prato', 50, 1); -- 250
select is((select commission_amount from _o), 25.00::numeric, 'new item recomputes the pending commission');

update quotes set discount_kind = 'percent', discount_value = 10 where id = 'abababab-abab-abab-abab-abababab4001';
select is((select commission_base from _o), 225.00::numeric, 'document discount lowers the base (250 − 10%)');
select is((select commission_amount from _o), 22.50::numeric, 'and the commission (10% of 225)');

update quotes set commission_rate = 5 where id = 'abababab-abab-abab-abab-abababab4001';
select is((select commission_amount from _o), 11.25::numeric, 'changing the % recomputes');

update quotes set commission_status = 'paid', commission_amount = 999 where id = 'abababab-abab-abab-abab-abababab4001';
select is((select commission_status from _o), 'pending', 'direct writes to commission_status are ignored');
select is((select commission_amount from _o), 11.25::numeric, 'direct writes to commission_amount are ignored');

select throws_like(
  $$ select mark_commissions_paid(array['abababab-abab-abab-abab-abababab4001'::uuid], current_date) $$,
  '%only owners and admins%', 'operator cannot pay commissions'
);

-- cancel / reopen
update quotes set status = 'cancelled' where id = 'abababab-abab-abab-abab-abababab4001';
select is((select commission_status from _o), 'cancelled', 'cancelled order -> cancelled commission');
update quotes set status = 'accepted' where id = 'abababab-abab-abab-abab-abababab4001';
select is((select commission_status from _o), 'pending', 'reopened order -> pending again');

select throws_ok(
  $$ update quotes set status = 'cancelled' where id = 'abababab-abab-abab-abab-abababab4002' $$,
  '23514', null, 'a quote (not an order) cannot be cancelled'
);

-- ================================================================== owner pays
select set_config('request.jwt.claim.sub', 'abababab-abab-abab-abab-abababab1001', true);

select is(
  mark_commissions_paid(
    array['abababab-abab-abab-abab-abababab4001'::uuid, 'abababab-abab-abab-abab-abababab4002'::uuid],
    '2026-12-05'
  ),
  1, 'owner pays in batch; only pending ones count'
);
select is((select commission_status from _o), 'paid', 'commission is paid');
select is((select commission_paid_at from _o), '2026-12-05'::date, 'payment date is stored');

select add_quick_quote_item('abababab-abab-abab-abab-abababab4001', 'Copo', 100, 1);
update quotes set status = 'cancelled' where id = 'abababab-abab-abab-abab-abababab4001';
select is((select commission_amount from _o), 11.25::numeric, 'paid commission is frozen after the order changes');
select is((select commission_status from _o), 'paid', 'and stays paid after the order is cancelled');

update quotes set status = 'accepted' where id = 'abababab-abab-abab-abab-abababab4001';
select lives_ok(
  $$ select undo_commission_payment('abababab-abab-abab-abab-abababab4001') $$,
  'owner can undo a payment'
);
select is((select commission_amount from _o), 15.75::numeric, 'undone -> pending with the current value (5% of 350 − 10%)');

-- ================================================================== other org
select set_config('request.jwt.claim.sub', 'cdcdcdcd-cdcd-cdcd-cdcd-cdcdcdcd1001', true);
select throws_like(
  $$ select mark_commissions_paid(array['abababab-abab-abab-abab-abababab4001'::uuid], current_date) $$,
  '%only owners and admins%', 'owner of another org cannot pay'
);

-- ================================================================== same total as the front
-- Mirrors src/lib/quotes/totals.test.ts "mesmo total do banco": items 250 + modeling 2h × R$ 80
-- (org default) = 410, − 10% = 369; and fixed R$ 90 with R$ 500 off = capped at the subtotal.
select set_config('request.jwt.claim.sub', 'abababab-abab-abab-abab-abababab1001', true);
insert into quotes (id, organization_id, client_name_snapshot, is_quick) values
  ('abababab-abab-abab-abab-abababab4003', 'abababab-abab-abab-abab-abababab0001', 'Cliente', true);
select add_quick_quote_item('abababab-abab-abab-abab-abababab4003', 'Vaso', 250, 1);
reset role;
select is(
  _quote_total('abababab-abab-abab-abab-abababab4003', 'abababab-abab-abab-abab-abababab0001',
    true, 'hours', 2, null, 0, 'percent', 10),
  369.00::numeric, 'hours modeling at the org default rate, minus 10%'
);
select is(
  _quote_total('abababab-abab-abab-abab-abababab4003', 'abababab-abab-abab-abab-abababab0001',
    true, 'fixed', 0, null, 90, 'amount', 500),
  0::numeric, 'R$ discount is capped at the subtotal'
);

select * from finish();
rollback;
