-- Guarda do proprietário (20261216000044): continua impedindo deixar a empresa sem dono, mas não
-- atrapalha as cascatas — apagar a conta de acesso ou a própria empresa tem de funcionar.
-- Self-contained fixtures, rolled back at the end.
-- Run with: supabase test db
begin;

create extension if not exists pgtap;

select plan(7);

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

-- ---------------------------------------------------------------- fixtures (as postgres)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'dadadada-dada-dada-dada-dadadada1001', 'authenticated', 'authenticated', 'dono-casc@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'dadadada-dada-dada-dada-dadadada1002', 'authenticated', 'authenticated', 'admin-casc@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'dadadada-dada-dada-dada-dadadada1003', 'authenticated', 'authenticated', 'dono2-casc@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug) values
  ('dadadada-dada-dada-dada-dadadada0001', 'Org Cascata', 'org-cascata-test'),
  ('dadadada-dada-dada-dada-dadadada0002', 'Org Dupla', 'org-dupla-test');

insert into organization_members (organization_id, user_id, role) values
  ('dadadada-dada-dada-dada-dadadada0001', 'dadadada-dada-dada-dada-dadadada1001', 'owner'),
  ('dadadada-dada-dada-dada-dadadada0001', 'dadadada-dada-dada-dada-dadadada1002', 'admin'),
  ('dadadada-dada-dada-dada-dadadada0002', 'dadadada-dada-dada-dada-dadadada1001', 'owner');

-- O segundo proprietário entra como entra na vida real: pelo aceite de convite.
set local app.accepting_invitation = 'on';
insert into organization_members (organization_id, user_id, role) values
  ('dadadada-dada-dada-dada-dadadada0002', 'dadadada-dada-dada-dada-dadadada1003', 'owner');
set local app.accepting_invitation = 'off';

-- ---------------------------------------------------------------- a proteção continua valendo
select throws_ok(
  $$delete from organization_members
      where organization_id = 'dadadada-dada-dada-dada-dadadada0001'
        and user_id = 'dadadada-dada-dada-dada-dadadada1001'$$,
  'organization must keep at least one owner',
  'remover o único proprietário pela equipe continua barrado'
);

select lives_ok(
  $$delete from organization_members
      where organization_id = 'dadadada-dada-dada-dada-dadadada0002'
        and user_id = 'dadadada-dada-dada-dada-dadadada1003'$$,
  'com dois proprietários, remover um segue permitido'
);

-- ---------------------------------------------------------------- cascata: apagar a empresa
select lives_ok(
  $$delete from organizations where id = 'dadadada-dada-dada-dada-dadadada0002'$$,
  'apagar a empresa leva os membros junto, inclusive o último proprietário'
);

select is_empty(
  $$select 1 from organization_members
      where organization_id = 'dadadada-dada-dada-dada-dadadada0002'$$,
  'nenhum membro sobra da empresa apagada'
);

-- ---------------------------------------------------------------- cascata: apagar o usuário
select lives_ok(
  $$delete from auth.users where id = 'dadadada-dada-dada-dada-dadadada1001'$$,
  'apagar a conta de acesso do único proprietário funciona'
);

select is_empty(
  $$select 1 from organization_members
      where user_id = 'dadadada-dada-dada-dada-dadadada1001'$$,
  'a associação do usuário apagado some junto'
);

-- A empresa continua existindo: apagar a conta de acesso não apaga os dados da empresa.
select isnt_empty(
  $$select 1 from organizations where id = 'dadadada-dada-dada-dada-dadadada0001'$$,
  'a empresa do usuário apagado continua lá, agora sem proprietário'
);

select * from finish();
rollback;
