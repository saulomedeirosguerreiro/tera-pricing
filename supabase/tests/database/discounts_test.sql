-- Descontos (20261207000021): set_quote_item_discount() percent / R$ per unit, limits, removal,
-- interaction with set_quote_item_total(), list_total_snapshot filled on insert, and cross-org
-- isolation. Uses a quick quote so prices are exact. Self-contained, rolled back at the end.
-- Run with: supabase test db
begin;

create extension if not exists pgtap;

select plan(16);

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

-- ---------------------------------------------------------------- fixtures (as postgres)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-dddd-dddd-dddd-dddddddd1002', 'authenticated', 'authenticated', 'operator-disc@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-cccc-cccc-cccc-cccccccc1001', 'authenticated', 'authenticated', 'owner-other-disc@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug) values
  ('dddddddd-dddd-dddd-dddd-dddddddd0001', 'Org Desc', 'org-desc-test'),
  ('cccccccc-cccc-cccc-cccc-cccccccc0001', 'Org Desc Other', 'org-desc-other-test');

insert into organization_members (organization_id, user_id, role) values
  ('dddddddd-dddd-dddd-dddd-dddddddd0001', 'dddddddd-dddd-dddd-dddd-dddddddd1002', 'operator'),
  ('cccccccc-cccc-cccc-cccc-cccccccc0001', 'cccccccc-cccc-cccc-cccc-cccccccc1001', 'owner');

insert into quotes (id, organization_id, client_name_snapshot, is_quick) values
  ('dddddddd-dddd-dddd-dddd-dddddddd4001', 'dddddddd-dddd-dddd-dddd-dddddddd0001', 'Cliente', true);

-- ================================================================== operator
select set_config('request.jwt.claim.sub', 'dddddddd-dddd-dddd-dddd-dddddddd1002', true);
set local role authenticated;

-- Vaso: 3 × R$ 12,00 = R$ 36,00
select add_quick_quote_item('dddddddd-dddd-dddd-dddd-dddddddd4001', 'Vaso', 12, 3);

create temp view _line as
  select * from quote_item_lines where quote_id = 'dddddddd-dddd-dddd-dddd-dddddddd4001';

select is((select list_total_snapshot from _line), 36.00::numeric, 'list total is filled on insert');
select is((select discount_kind from _line), null, 'no discount by default');

select lives_ok(
  $$ select set_quote_item_discount((select id from _line), 'amount', 1) $$,
  'operator can set an R$ per unit discount'
);
select is((select total_snapshot from _line), 33.00::numeric, 'R$ 1,00/un off 3 × 12 = 33,00');
select is((select unit_price_snapshot from _line), 12::numeric, 'unit price stays the list price');

select lives_ok(
  $$ select set_quote_item_discount((select id from _line), 'percent', 5) $$,
  'operator can switch to a percent discount'
);
select is((select total_snapshot from _line), 34.20::numeric, '5% off 36,00 = 34,20');

select throws_like(
  $$ select set_quote_item_discount((select id from _line), 'percent', 101) $$,
  '%exceed 100%', 'percent above 100 is refused'
);
select throws_like(
  $$ select set_quote_item_discount((select id from _line), 'amount', 12.5) $$,
  '%exceed the unit price%', 'R$ discount above the unit price is refused'
);
select throws_like(
  $$ select set_quote_item_discount((select id from _line), 'bogus', 1) $$,
  '%invalid discount kind%', 'unknown kind is refused'
);

-- Typed total keeps the discount applied on top (new list total 60 → 5% off = 57).
select lives_ok(
  $$ select set_quote_item_total((select id from _line), 60) $$,
  'custom total with a discount'
);
select is((select total_snapshot from _line), 57.00::numeric, 'discount stays applied over the typed total');
select is((select list_total_snapshot from _line), 60::numeric, 'typed total becomes the list total');

select lives_ok(
  $$ select set_quote_item_discount((select id from _line), null, null) $$,
  'null removes the discount'
);
select is((select total_snapshot from _line), 60::numeric, 'total back to the list total');

select set_config('test.item_id', (select id::text from _line), true);

reset role;

-- ================================================================== cross-org isolation
select set_config('request.jwt.claim.sub', 'cccccccc-cccc-cccc-cccc-cccccccc1001', true);
set local role authenticated;

select throws_like(
  $$ select set_quote_item_discount(current_setting('test.item_id')::uuid, 'percent', 50) $$,
  '%not a member of this organization%',
  'a user from another organization cannot discount another org''s item'
);

reset role;

select * from finish();

rollback;
