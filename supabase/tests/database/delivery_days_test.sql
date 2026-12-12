-- Prazo de entrega (20261207000023): delivery_days opcional, inteiro > 0; has_artwork padrão false.
-- Run with: supabase test db
begin;

create extension if not exists pgtap;

select plan(5);

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

insert into organizations (id, name, slug) values
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'Org Prazo', 'org-prazo-test');
insert into quotes (id, organization_id, client_name_snapshot) values
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeee4001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeee0001', 'Cliente');

select is(
  (select delivery_days from quotes where id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001'),
  null::integer,
  'novo documento começa sem prazo'
);
select is(
  (select has_artwork from quotes where id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001'),
  false,
  'possui arte começa como Não'
);
select lives_ok(
  $$update quotes set delivery_days = 7, has_artwork = true where id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001'$$,
  'aceita 7 dias com arte'
);
select throws_ok(
  $$update quotes set delivery_days = 0 where id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001'$$,
  '23514',
  null,
  'recusa 0 dias'
);
select lives_ok(
  $$update quotes set delivery_days = null where id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeee4001'$$,
  'pode voltar a ficar vazio'
);

select * from finish();
rollback;
