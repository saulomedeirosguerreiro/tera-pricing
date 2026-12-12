-- Vendedores (20261207000022): RLS isolation, operator CRUD, commission range and pairing with the
-- seller, delete keeps the name snapshot and clears the commission, org default 7%.
-- Run with: supabase test db
begin;

create extension if not exists pgtap;

select plan(18);

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

-- ---------------------------------------------------------------- fixtures (as postgres)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'abababab-abab-abab-abab-abababab1002', 'authenticated', 'authenticated', 'operator-sel@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'cdcdcdcd-cdcd-cdcd-cdcd-cdcdcdcd1001', 'authenticated', 'authenticated', 'owner-other-sel@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug) values
  ('abababab-abab-abab-abab-abababab0001', 'Org Sel', 'org-sel-test'),
  ('cdcdcdcd-cdcd-cdcd-cdcd-cdcdcdcd0001', 'Org Sel Other', 'org-sel-other-test');

insert into organization_members (organization_id, user_id, role) values
  ('abababab-abab-abab-abab-abababab0001', 'abababab-abab-abab-abab-abababab1002', 'operator'),
  ('cdcdcdcd-cdcd-cdcd-cdcd-cdcdcdcd0001', 'cdcdcdcd-cdcd-cdcd-cdcd-cdcdcdcd1001', 'owner');

insert into quotes (id, organization_id, client_name_snapshot) values
  ('abababab-abab-abab-abab-abababab4001', 'abababab-abab-abab-abab-abababab0001', 'Cliente');

select is(
  (select default_commission_rate from organizations where id = 'abababab-abab-abab-abab-abababab0001'),
  7::numeric, 'organizations start with a 7% default commission'
);
select is(
  (select seller_id from quotes where id = 'abababab-abab-abab-abab-abababab4001'),
  null, 'existing/new quotes start without a seller'
);

-- ================================================================== operator
select set_config('request.jwt.claim.sub', 'abababab-abab-abab-abab-abababab1002', true);
set local role authenticated;

select lives_ok(
  $$ insert into sellers (id, organization_id, name, pix_key, email, phone, document, user_id)
     values ('abababab-abab-abab-abab-abababab5001', 'abababab-abab-abab-abab-abababab0001',
             'Ana Souza', 'ana@pix.com', 'ana@tera.com', '11988887777', '52998224725',
             'abababab-abab-abab-abab-abababab1002') $$,
  'operator can create a seller'
);
select throws_ok(
  $$ insert into sellers (organization_id, name, document)
     values ('abababab-abab-abab-abab-abababab0001', 'Doc ruim', '123') $$,
  '23514', null, 'document must be 11 or 14 digits'
);
select lives_ok(
  $$ insert into sellers (organization_id, name, document)
     values ('abababab-abab-abab-abab-abababab0001', 'CNPJ alfanumérico', '12ABC34501DE35') $$,
  'alphanumeric CNPJ (12 of 0-9/A-Z + 2 digits) is accepted'
);
select throws_ok(
  $$ insert into sellers (organization_id, name, document)
     values ('abababab-abab-abab-abab-abababab0001', 'DV com letra', '12ABC34501DEXX') $$,
  '23514', null, 'CNPJ check digits must be numeric'
);
select lives_ok(
  $$ update sellers set image_path = 'abababab-abab-abab-abab-abababab0001/sellers/abababab-abab-abab-abab-abababab5001-1.webp'
     where id = 'abababab-abab-abab-abab-abababab5001' $$,
  'seller photo inside the org folder is accepted'
);
select throws_ok(
  $$ update sellers set image_path = 'cdcdcdcd-cdcd-cdcd-cdcd-cdcdcdcd0001/sellers/x.webp'
     where id = 'abababab-abab-abab-abab-abababab5001' $$,
  '23514', null, 'seller photo must live in the seller''s own org folder'
);
select throws_ok(
  $$ insert into sellers (organization_id, name, document)
     values ('abababab-abab-abab-abab-abababab0001', 'Minúscula', '12abc34501de35') $$,
  '23514', null, 'document is stored uppercase'
);

select lives_ok(
  $$ update quotes set seller_id = 'abababab-abab-abab-abab-abababab5001',
       seller_name_snapshot = 'Ana Souza', commission_rate = 7
     where id = 'abababab-abab-abab-abab-abababab4001' $$,
  'operator assigns a seller with 7% commission'
);
select throws_ok(
  $$ update quotes set commission_rate = 4 where id = 'abababab-abab-abab-abab-abababab4001' $$,
  '23514', null, 'commission below 5% is refused'
);
select throws_ok(
  $$ update quotes set commission_rate = 11 where id = 'abababab-abab-abab-abab-abababab4001' $$,
  '23514', null, 'commission above 10% is refused'
);
select lives_ok(
  $$ update quotes set commission_rate = 10, doc_type = 'order'
     where id = 'abababab-abab-abab-abab-abababab4001' $$,
  '10% is accepted and converting to order keeps the row'
);
select is(
  (select seller_id from quotes where id = 'abababab-abab-abab-abab-abababab4001'),
  'abababab-abab-abab-abab-abababab5001'::uuid, 'the order keeps its seller'
);

reset role;

-- ================================================================== cross-org isolation
select set_config('request.jwt.claim.sub', 'cdcdcdcd-cdcd-cdcd-cdcd-cdcdcdcd1001', true);
set local role authenticated;

select is((select count(*) from sellers)::int, 0, 'another org cannot see the sellers');
select throws_ok(
  $$ insert into sellers (organization_id, name) values ('abababab-abab-abab-abab-abababab0001', 'Intruso') $$,
  '42501', null, 'another org cannot create a seller here'
);

reset role;

-- ================================================================== delete keeps history
delete from sellers where id = 'abababab-abab-abab-abab-abababab5001';

select is(
  (select seller_name_snapshot from quotes where id = 'abababab-abab-abab-abab-abababab4001'),
  'Ana Souza', 'deleting the seller keeps the name snapshot'
);
select is(
  (select commission_rate from quotes where id = 'abababab-abab-abab-abab-abababab4001'),
  null, 'and clears the commission (no seller, no commission)'
);

select * from finish();

rollback;
