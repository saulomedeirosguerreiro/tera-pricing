-- customers.show_name_with_logo (migration 20261213000041): nasce true (o PDF continua mostrando
-- o nome ao lado da logo) e um membro da empresa consegue desligar.
-- Self-contained fixtures, rolled back at the end.
-- Run with: supabase test db
begin;

create extension if not exists pgtap;

select plan(3);

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

-- ---------------------------------------------------------------- fixtures (as postgres, bypasses RLS)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c11001', 'authenticated', 'authenticated', 'operator-logo@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', 'Org Logo', 'org-logo-test');

insert into organization_members (organization_id, user_id, role) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c11001', 'operator');

insert into customers (id, organization_id, name) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c12001', 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', 'VICTA');

select col_not_null('customers', 'show_name_with_logo', 'show_name_with_logo não aceita nulo');

select is(
  (select show_name_with_logo from customers where id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c12001'),
  true,
  'cliente novo nasce mostrando o nome ao lado da logo'
);

-- ---------------------------------------------------------------- operator desliga
set local role authenticated;
set local request.jwt.claims to '{"sub": "c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c11001", "role": "authenticated"}';

update customers set show_name_with_logo = false
  where id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c12001';

select is(
  (select show_name_with_logo from customers where id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c12001'),
  false,
  'membro da empresa consegue esconder o nome'
);

reset role;

select * from finish();

rollback;
