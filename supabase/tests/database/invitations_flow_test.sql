-- Fluxo de convites (20261207000026): preview by token, email must match, re-invite replaces,
-- members refused, owner invites, owner removal rules. Self-contained, rolled back at the end.
-- Run with: supabase test db
begin;

create extension if not exists pgtap;

select plan(22);

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

-- ---------------------------------------------------------------- fixtures (as postgres)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'efefefef-efef-efef-efef-efefefef1001', 'authenticated', 'authenticated', 'owner-inv@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'efefefef-efef-efef-efef-efefefef1002', 'authenticated', 'authenticated', 'admin-inv@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'efefefef-efef-efef-efef-efefefef1003', 'authenticated', 'authenticated', 'Novo-Inv@Test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'efefefef-efef-efef-efef-efefefef1004', 'authenticated', 'authenticated', 'intruso-inv@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'efefefef-efef-efef-efef-efefefef1005', 'authenticated', 'authenticated', 'socio-inv@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug) values
  ('efefefef-efef-efef-efef-efefefef0001', 'Org Convite', 'org-convite-test');

insert into organization_members (organization_id, user_id, role) values
  ('efefefef-efef-efef-efef-efefefef0001', 'efefefef-efef-efef-efef-efefefef1001', 'owner'),
  ('efefefef-efef-efef-efef-efefefef0001', 'efefefef-efef-efef-efef-efefefef1002', 'admin');

create temp table _t (k text primary key, token text);
grant all on _t to authenticated, anon;

-- ================================================================== owner invites
select set_config('request.jwt.claim.sub', 'efefefef-efef-efef-efef-efefefef1001', true);
set local role authenticated;

insert into _t values ('first', create_invitation('efefefef-efef-efef-efef-efefefef0001', 'novo-inv@test.local', 'operator'));
insert into _t values ('second', create_invitation('efefefef-efef-efef-efef-efefefef0001', ' NOVO-inv@test.local ', 'admin'));

select is(
  (select count(*)::int from invitations where organization_id = 'efefefef-efef-efef-efef-efefefef0001' and accepted_at is null),
  1, 're-inviting the same email (any case) replaces the pending invite'
);
select is(
  (select email from invitations where organization_id = 'efefefef-efef-efef-efef-efefefef0001'),
  'novo-inv@test.local', 'email is stored trimmed and lowercase'
);

select throws_like(
  $$ select create_invitation('efefefef-efef-efef-efef-efefefef0001', 'ADMIN-inv@test.local', 'operator') $$,
  '%already a member%', 'cannot invite someone who already is a member'
);

-- ================================================================== preview (anon)
reset role;
set local role anon;
select is((select status from peek_invitation((select token from _t where k = 'second'))), 'valid', 'anon sees a valid invite');
select is((select org_name from peek_invitation((select token from _t where k = 'second'))), 'Org Convite', 'with the org name');
select is((select role from peek_invitation((select token from _t where k = 'second'))), 'admin', 'and the role');
select is((select count(*)::int from peek_invitation((select token from _t where k = 'first'))), 0, 'the replaced link no longer exists');
select is((select count(*)::int from peek_invitation('nope')), 0, 'unknown token -> no row');

-- ================================================================== accept
reset role;
select set_config('request.jwt.claim.sub', 'efefefef-efef-efef-efef-efefefef1004', true);
set local role authenticated;
select throws_like(
  $$ select accept_invitation((select token from _t where k = 'second')) $$,
  '%invitation is for another email%', 'another account cannot use the link'
);

select set_config('request.jwt.claim.sub', 'efefefef-efef-efef-efef-efefefef1003', true);
select is(
  (select granted_role from accept_invitation((select token from _t where k = 'second'))),
  'admin', 'invited email (different case) accepts and gets the invite role'
);
select is((select status from peek_invitation((select token from _t where k = 'second'))), 'used', 'preview shows used after accepting');

-- ================================================================== owner invites / owner removal
select set_config('request.jwt.claim.sub', 'efefefef-efef-efef-efef-efefefef1002', true);
select throws_like(
  $$ select create_invitation('efefefef-efef-efef-efef-efefefef0001', 'socio-inv@test.local', 'owner') $$,
  '%only an owner can invite another owner%', 'admin cannot invite an owner'
);

select set_config('request.jwt.claim.sub', 'efefefef-efef-efef-efef-efefefef1001', true);
insert into _t values ('owner', create_invitation('efefefef-efef-efef-efef-efefefef0001', 'socio-inv@test.local', 'owner'));

select set_config('request.jwt.claim.sub', 'efefefef-efef-efef-efef-efefefef1005', true);
select is(
  (select granted_role from accept_invitation((select token from _t where k = 'owner'))),
  'owner', 'an owner invite can be accepted (used to be blocked by protect_owner_role)'
);

select set_config('request.jwt.claim.sub', 'efefefef-efef-efef-efef-efefefef1002', true);
select throws_like(
  $$ delete from organization_members where user_id = 'efefefef-efef-efef-efef-efefefef1005' $$,
  '%only an owner can remove another owner%', 'admin cannot remove an owner'
);
select lives_ok(
  $$ update organization_members set role = 'operator' where user_id = 'efefefef-efef-efef-efef-efefefef1003' $$,
  'admin can change a non-owner role'
);
select throws_like(
  $$ update organization_members set role = 'admin' where user_id = 'efefefef-efef-efef-efef-efefefef1005' $$,
  '%only an owner can grant or revoke the owner role%', 'admin cannot demote an owner'
);
select lives_ok(
  $$ delete from organization_members where user_id = 'efefefef-efef-efef-efef-efefefef1003' $$,
  'admin can remove a non-owner'
);

select set_config('request.jwt.claim.sub', 'efefefef-efef-efef-efef-efefefef1001', true);
select lives_ok(
  $$ delete from organization_members where user_id = 'efefefef-efef-efef-efef-efefefef1005' $$,
  'owner can remove another owner'
);
select throws_like(
  $$ delete from organization_members where user_id = 'efefefef-efef-efef-efef-efefefef1001' $$,
  '%at least one owner%', 'the last owner stays'
);

-- ================================================================== pending list / cancel
insert into _t values ('pending', create_invitation('efefefef-efef-efef-efef-efefefef0001', 'outro-inv@test.local', 'operator'));
select is(
  (select count(*)::int from invitations where accepted_at is null and organization_id = 'efefefef-efef-efef-efef-efefefef0001'),
  1, 'owner sees the pending invite'
);
delete from invitations where email = 'outro-inv@test.local';
select is((select count(*)::int from peek_invitation((select token from _t where k = 'pending'))), 0, 'cancelled invite no longer works');

-- removed member is gone
select is(
  (select count(*)::int from organization_members where organization_id = 'efefefef-efef-efef-efef-efefefef0001'),
  2, 'owner + admin remain'
);

select * from finish();
rollback;
