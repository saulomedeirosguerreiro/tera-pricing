-- calculate_quote_tiers() pgTAP suite: cross-checks the SQL port of the pricing formula against
-- the same golden fixture src/lib/calc/calc.test.ts asserts in TypeScript ("Modelo 5 cm" × 50 un,
-- supabase/seed.sql: unitCost≈41.821944, price=R$100,40, total=R$5.020,00) — the two
-- implementations must agree, or an operator and an owner would see different suggested prices
-- for the same product. Self-contained fixtures, rolled back at the end.
-- Run with: supabase test db
begin;

create extension if not exists pgtap;

select plan(7);

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

-- ---------------------------------------------------------------- fixtures (as postgres, bypasses RLS)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-cccc-cccc-cccc-cccccccc1001', 'authenticated', 'authenticated', 'owner-calc@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-cccc-cccc-cccc-cccccccc1002', 'authenticated', 'authenticated', 'operator-calc@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-dddd-dddd-dddd-dddddddd1001', 'authenticated', 'authenticated', 'owner-other@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug) values
  ('cccccccc-cccc-cccc-cccc-cccccccc0001', 'Org Calc', 'org-calc-test'),
  ('dddddddd-dddd-dddd-dddd-dddddddd0001', 'Org Other', 'org-other-calc-test');

insert into organization_members (organization_id, user_id, role) values
  ('cccccccc-cccc-cccc-cccc-cccccccc0001', 'cccccccc-cccc-cccc-cccc-cccccccc1001', 'owner'),
  ('cccccccc-cccc-cccc-cccc-cccccccc0001', 'cccccccc-cccc-cccc-cccc-cccccccc1002', 'operator'),
  ('dddddddd-dddd-dddd-dddd-dddddddd0001', 'dddddddd-dddd-dddd-dddd-dddddddd1001', 'owner');

-- Explicit values on purpose: these are the settings the golden fixture (R$100,40 for "Modelo 5 cm"
-- × 50 un, src/lib/calc/calc.test.ts) was computed with. The column defaults are only the starter
-- numbers for new accounts and change over time (20261208000032) — the fixture must not follow them.
insert into operation_profiles
  (id, organization_id, name, printer_price, maintenance_hour, swap_seconds, labor_rate_hour, order_setup_min, guard_pct, profit_pct, margin_pct)
values
  ('cccccccc-cccc-cccc-cccc-cccccccc2001', 'cccccccc-cccc-cccc-cccc-cccccccc0001', 'Padrão', 8000, 0.40, 55, 30, 30, 20, 100, 35);

insert into products (id, organization_id, operation_profile_id, name, slice_time_raw, prep_time_raw, color_changes, post_processing_min, packaging_cost) values
  ('cccccccc-cccc-cccc-cccc-cccccccc3001', 'cccccccc-cccc-cccc-cccc-cccccccc0001', 'cccccccc-cccc-cccc-cccc-cccccccc2001',
   'Modelo 5 cm', '4h53m', '7m16s', 134, 5, 1.50);

insert into product_filaments (product_id, position, color_hex, model_grams, support_grams, purge_grams, tower_grams) values
  ('cccccccc-cccc-cccc-cccc-cccccccc3001', 0, '#F2A33A', 3.82, 2.12, 24.45, 8.99),
  ('cccccccc-cccc-cccc-cccc-cccccccc3001', 1, '#4A2A12', 0.13, 0.13, 6.89, 1.26),
  ('cccccccc-cccc-cccc-cccc-cccccccc3001', 2, '#3E7A2C', 1.07, 0.50, 11.64, 2.47),
  ('cccccccc-cccc-cccc-cccc-cccccccc3001', 3, '#FFFFFF', 0.04, 0.01, 9.15, 0.67);

reset role;

-- ================================================================== owner: matches the TS golden fixture
select set_config('request.jwt.claim.sub', 'cccccccc-cccc-cccc-cccc-cccccccc1001', true);
set local role authenticated;

select is(
  (select price from calculate_quote_tiers('cccccccc-cccc-cccc-cccc-cccccccc3001', array[50]) limit 1),
  100.40::numeric,
  'owner: price for 50 un matches the TS golden fixture (R$100,40)'
);
select is(
  (select total from calculate_quote_tiers('cccccccc-cccc-cccc-cccc-cccccccc3001', array[50]) limit 1),
  5020.00::numeric,
  'owner: total for 50 un matches the TS golden fixture (R$5.020,00)'
);
select is(
  (select price from calculate_quote_tiers('cccccccc-cccc-cccc-cccc-cccccccc3001', array[1]) limit 1),
  100.40::numeric,
  'owner: price per unit does not change with quantity (no more plate-batching)'
);

reset role;

-- ================================================================== operator: same numbers, despite
-- never being able to read operation_profiles directly — this is the whole point of the RPC.
select set_config('request.jwt.claim.sub', 'cccccccc-cccc-cccc-cccc-cccccccc1002', true);
set local role authenticated;

select is((select count(*) from operation_profiles)::int, 0, 'operator cannot read operation_profiles at all (sanity check)');
select is(
  (select price from calculate_quote_tiers('cccccccc-cccc-cccc-cccc-cccccccc3001', array[50]) limit 1),
  100.40::numeric,
  'operator: gets the exact same suggested price via the RPC, without ever reading cost/margin columns'
);
select is(
  (select array_agg(quantity order by quantity) from calculate_quote_tiers('cccccccc-cccc-cccc-cccc-cccccccc3001', array[1, 10, 50])),
  array[1, 10, 50],
  'operator: one row per requested quantity, in order'
);

reset role;

-- ================================================================== cross-org isolation
select set_config('request.jwt.claim.sub', 'dddddddd-dddd-dddd-dddd-dddddddd1001', true);
set local role authenticated;

select throws_like(
  $$ select * from calculate_quote_tiers('cccccccc-cccc-cccc-cccc-cccccccc3001', array[50]) $$,
  '%not a member of this organization%',
  'a user from a different organization cannot price another org''s product'
);

reset role;

select * from finish();

rollback;
