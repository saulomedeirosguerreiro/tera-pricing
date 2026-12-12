-- add_quote_item()/set_quote_item_total()/quote_item_lines pgTAP suite: proves an operator can
-- price and add a line to a quote without ever reading operation_profiles or
-- quote_items.cost_breakdown_snapshot, that nobody (not even owner) can write quote_items except
-- through the two RPCs, and that the numbers match the same golden fixture as
-- calculate_quote_tiers_test.sql / src/lib/calc/calc.test.ts ("Modelo 5 cm" × 50 un: price =
-- R$100,40, total = R$5.020,00). Self-contained fixtures, rolled back at the end.
-- Run with: supabase test db
begin;

create extension if not exists pgtap;

select plan(15);

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

-- ---------------------------------------------------------------- fixtures (as postgres, bypasses RLS)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'eeeeeeee-eeee-eeee-eeee-eeeeeeee1001', 'authenticated', 'authenticated', 'owner-qi@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'eeeeeeee-eeee-eeee-eeee-eeeeeeee1002', 'authenticated', 'authenticated', 'operator-qi@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'ffffffff-ffff-ffff-ffff-ffffffff1001', 'authenticated', 'authenticated', 'owner-other-qi@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug) values
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'Org QI', 'org-qi-test'),
  ('ffffffff-ffff-ffff-ffff-ffffffff0001', 'Org QI Other', 'org-qi-other-test');

insert into organization_members (organization_id, user_id, role) values
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeee1001', 'owner'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeee1002', 'operator'),
  ('ffffffff-ffff-ffff-ffff-ffffffff0001', 'ffffffff-ffff-ffff-ffff-ffffffff1001', 'owner');

-- Explicit values on purpose: these are the settings the golden fixture (R$100,40 for "Modelo 5 cm"
-- × 50 un, src/lib/calc/calc.test.ts) was computed with. The column defaults are only the starter
-- numbers for new accounts and change over time (20261208000032) — the fixture must not follow them.
insert into operation_profiles
  (id, organization_id, name, printer_price, maintenance_hour, swap_seconds, labor_rate_hour, order_setup_min, guard_pct, profit_pct, margin_pct)
values
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeee2001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'Padrão', 8000, 0.40, 55, 30, 30, 20, 100, 35);

insert into products (id, organization_id, operation_profile_id, name, slice_time_raw, prep_time_raw, color_changes, post_processing_min, packaging_cost) values
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeee3001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeee2001',
   'Modelo 5 cm', '4h53m', '7m16s', 134, 5, 1.50);

insert into product_filaments (product_id, position, color_hex, model_grams, support_grams, purge_grams, tower_grams) values
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeee3001', 0, '#F2A33A', 3.82, 2.12, 24.45, 8.99),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeee3001', 1, '#4A2A12', 0.13, 0.13, 6.89, 1.26),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeee3001', 2, '#3E7A2C', 1.07, 0.50, 11.64, 2.47),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeee3001', 3, '#FFFFFF', 0.04, 0.01, 9.15, 0.67);

reset role;

-- ================================================================== operator: full happy path
select set_config('request.jwt.claim.sub', 'eeeeeeee-eeee-eeee-eeee-eeeeeeee1002', true);
set local role authenticated;

insert into quotes (id, organization_id, client_name_snapshot, client_contact, doc_type, status)
values ('eeeeeeee-eeee-eeee-eeee-eeeeeeee4001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'Cliente de teste', '', 'quote', 'draft');

select is((select count(*) from operation_profiles)::int, 0, 'operator cannot read operation_profiles at all (sanity check)');

select lives_ok(
  $$ select add_quote_item('eeeeeeee-eeee-eeee-eeee-eeeeeeee4001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeee3001', 50) $$,
  'operator can add a quote item via add_quote_item() without reading operation_profiles'
);

select is(
  (select total_snapshot from quote_item_lines where quote_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001'),
  5020.00::numeric,
  'total matches the TS/SQL golden fixture (R$5.020,00) for 50 un'
);
select is(
  (select unit_price_snapshot from quote_item_lines where quote_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001'),
  100.40::numeric,
  'unit price matches the golden fixture (R$100,40)'
);
select is(
  (select is_custom_total from quote_item_lines where quote_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001'),
  false,
  'freshly added item is not a custom total'
);
select is(
  (select count(*) from quote_items where quote_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001')::int,
  0,
  'operator reading the base quote_items table directly sees zero rows (cost_breakdown_snapshot stays hidden)'
);

select throws_like(
  $$ insert into quote_items (quote_id, product_id, product_name_snapshot, quantity, unit_price_snapshot, total_snapshot, suggested_total_snapshot)
     values ('eeeeeeee-eeee-eeee-eeee-eeeeeeee4001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeee3001', 'hack', 1, 0, 0, 0) $$,
  '%row-level security%',
  'operator cannot insert into quote_items directly, only through add_quote_item()'
);

-- Custom total, then revert to suggested (the original sketch's "↺" button).
select lives_ok(
  $$ select set_quote_item_total(
       (select id from quote_item_lines where quote_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001'),
       20.00
     ) $$,
  'operator can set a custom total via set_quote_item_total()'
);
select is(
  (select total_snapshot from quote_item_lines where quote_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001'),
  20.00::numeric,
  'custom total is stored as given'
);
select is(
  (select is_custom_total from quote_item_lines where quote_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001'),
  true,
  'is_custom_total is true after a custom total is set'
);

select lives_ok(
  $$ select set_quote_item_total(
       (select id from quote_item_lines where quote_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001'),
       null
     ) $$,
  'operator can revert to the suggested total by passing null'
);
select is(
  (select total_snapshot from quote_item_lines where quote_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001'),
  5020.00::numeric,
  'reverted total matches the originally suggested total'
);
select is(
  (select is_custom_total from quote_item_lines where quote_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001'),
  false,
  'is_custom_total is false again after reverting'
);

reset role;

-- ================================================================== owner: can read the base table in full
select set_config('request.jwt.claim.sub', 'eeeeeeee-eeee-eeee-eeee-eeeeeeee1001', true);
set local role authenticated;

select isnt(
  (select cost_breakdown_snapshot from quote_items where quote_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001'),
  '{}'::jsonb,
  'owner can read the full cost_breakdown_snapshot from the base table'
);

reset role;

-- ================================================================== cross-org isolation
select set_config('request.jwt.claim.sub', 'ffffffff-ffff-ffff-ffff-ffffffff1001', true);
set local role authenticated;

select throws_like(
  $$ select add_quote_item('eeeeeeee-eeee-eeee-eeee-eeeeeeee4001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeee3001', 10) $$,
  '%not a member of this organization%',
  'a user from a different organization cannot add an item to another org''s quote'
);

reset role;

select * from finish();

rollback;
