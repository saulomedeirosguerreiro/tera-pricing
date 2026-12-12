-- RLS + RPC test suite (pgTAP). Self-contained: builds its own fixtures (two organizations,
-- users with different roles, products/customers/quotes/invitations), asserts the required
-- isolation/role behaviour, then rolls everything back so it never touches supabase/seed.sql
-- data. Run with: supabase test db
begin;

create extension if not exists pgtap;

select plan(26);

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

-- ---------------------------------------------------------------- fixtures (as postgres, bypasses RLS)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1001', 'authenticated', 'authenticated', 'owner-a@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1002', 'authenticated', 'authenticated', 'admin-a@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1003', 'authenticated', 'authenticated', 'operator-a@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1004', 'authenticated', 'authenticated', 'invitee-a@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb1001', 'authenticated', 'authenticated', 'owner-b@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001', 'Org A', 'org-a-test'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0001', 'Org B', 'org-b-test');

insert into organization_members (organization_id, user_id, role) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1001', 'owner'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1002', 'admin'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1003', 'operator'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb1001', 'owner');

insert into operation_profiles (id, organization_id, name) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa2001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001', 'Padrão A'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb2001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0001', 'Padrão B');

insert into products (id, organization_id, operation_profile_id, name) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa3001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa2001', 'Produto A'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb3001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb2001', 'Produto B');

insert into customers (id, organization_id, name) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa4001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001', 'Cliente A'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb4001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0001', 'Cliente B');

insert into quotes (id, organization_id, customer_id, client_name_snapshot) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa5001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa4001', 'Cliente A'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb5001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb4001', 'Cliente B');

reset role;

-- ================================================================== org isolation (as operator-a)
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1003', true);
set local role authenticated;

select is((select count(*) from products)::int, 1, 'operator A sees exactly their own org''s products');
select is((select count(*) from products where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb3001')::int, 0, 'operator A cannot read org B''s product by id');

do $$
declare n int;
begin
  update products set name = 'hacked' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb3001';
  get diagnostics n = row_count;
  perform set_config('test.tmp_rowcount', n::text, true);
end $$;
select is(current_setting('test.tmp_rowcount')::int, 0, 'operator A cannot update org B''s product');

select is((select count(*) from customers)::int, 1, 'operator A sees exactly their own org''s customers');
select is((select count(*) from customers where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb4001')::int, 0, 'operator A cannot read org B''s customer');

select is((select count(*) from quotes)::int, 1, 'operator A sees exactly their own org''s quotes');
select is((select count(*) from quotes where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb5001')::int, 0, 'operator A cannot read org B''s quote');

-- operation_profiles: owner/admin only, per the Fase 0 product decision
select is((select count(*) from operation_profiles)::int, 0, 'operator A cannot read operation_profiles at all, even for their own org');
select is((select count(*) from operation_profile_options)::int, 1, 'operator A can still see the cost-free profile name via operation_profile_options');
select throws_like(
  $$ insert into operation_profiles (organization_id, name) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001', 'x') $$,
  '%row-level security policy%',
  'operator A cannot insert into operation_profiles'
);

-- organization_members: operator cannot grant themselves/others a role change
do $$
declare n int;
begin
  update organization_members set role = 'owner' where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1003';
  get diagnostics n = row_count;
  perform set_config('test.tmp_rowcount', n::text, true);
end $$;
select is(current_setting('test.tmp_rowcount')::int, 0, 'operator A cannot self-escalate role (no UPDATE policy for operator)');

-- invitations: operator cannot invite
select throws_like(
  $$ select create_invitation('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001', 'x@test.local', 'operator') $$,
  '%only an owner or admin%',
  'operator A cannot create an invitation'
);

reset role;

-- ================================================================== owner/admin checks (as admin-a)
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1002', true);
set local role authenticated;

select is((select count(*) from operation_profiles)::int, 1, 'admin A can read their org''s operation_profiles');
select throws_like(
  $$ update organization_members set role = 'owner' where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1003' and organization_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001' $$,
  '%only an owner can grant or revoke the owner role%',
  'admin A cannot promote anyone to owner'
);

reset role;

-- ================================================================== owner checks + invite flow (as owner-a)
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1001', true);
set local role authenticated;

select throws_like(
  $$ update organization_members set role = 'operator' where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1001' and organization_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001' $$,
  '%must keep at least one owner%',
  'the sole owner cannot demote themselves (would leave the org without an owner)'
);

select ok(
  (select create_invitation('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001', 'convidado@test.local', 'operator')) is not null,
  'owner A can create an invitation'
);

reset role;

-- ================================================================== accept_invitation (as invitee / postgres for setup)
-- Create one valid invite and one pre-expired invite directly as postgres (bypasses RLS,
-- equivalent to the owner-only create_invitation path already proven above) so we control
-- expires_at precisely for the "expired" case.
insert into invitations (organization_id, email, role, token_hash, expires_at, created_by) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001', 'invitee-a@test.local', 'operator', encode(digest('valid-token-fixture', 'sha256'), 'hex'), now() + interval '1 hour', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1001'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001', 'expirado@test.local', 'operator', encode(digest('expired-token-fixture', 'sha256'), 'hex'), now() - interval '1 hour', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1001');

select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1004', true);
set local role authenticated;

select throws_like(
  $$ select accept_invitation('not-a-real-token') $$,
  '%invalid invitation token%',
  'accept_invitation rejects an unknown token'
);

select throws_like(
  $$ select accept_invitation('expired-token-fixture') $$,
  '%invitation expired%',
  'accept_invitation rejects an expired token'
);

select results_eq(
  $$ select granted_role from accept_invitation('valid-token-fixture') $$,
  $$ values ('operator'::text) $$,
  'accept_invitation grants exactly the role the invite was created with (operator), never a higher one'
);

select throws_like(
  $$ select accept_invitation('valid-token-fixture') $$,
  '%invitation already used%',
  'accept_invitation rejects re-using an already-accepted token'
);

reset role;

select is(
  (select role from organization_members where organization_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001' and user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa1004'),
  'operator',
  'invitee was actually added to organization_members with the invited role'
);

-- ================================================================== anon: no access anywhere
set local role anon;
select set_config('request.jwt.claim.sub', '', true);

select is((select count(*) from organizations)::int, 0, 'anon cannot read organizations');
select is((select count(*) from products)::int, 0, 'anon cannot read products');
select is((select count(*) from customers)::int, 0, 'anon cannot read customers');
select is((select count(*) from quotes)::int, 0, 'anon cannot read quotes');
select is((select count(*) from operation_profiles)::int, 0, 'anon cannot read operation_profiles');

reset role;

select * from finish();

rollback;
