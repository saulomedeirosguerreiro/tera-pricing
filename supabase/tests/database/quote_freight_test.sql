-- Frete do orçamento/pedido (migration 20261214000042): nasce "a combinar", o valor só existe no
-- frete cobrado, soma no total da venda depois do desconto e fica fora da comissão.
-- Self-contained fixtures, rolled back at the end.
-- Run with: supabase test db
begin;

create extension if not exists pgtap;

select plan(11);

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

-- ---------------------------------------------------------------- fixtures (as postgres, bypasses RLS)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e71001', 'authenticated', 'authenticated', 'owner-freight@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug) values
  ('e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e70001', 'Org Frete', 'org-freight-test');

insert into organization_members (organization_id, user_id, role) values
  ('e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e70001', 'e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e71001', 'owner');

insert into sellers (id, organization_id, name, default_commission_rate) values
  ('e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e72001', 'e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e70001', 'Ana', 10);

insert into quotes (id, organization_id, client_name_snapshot, is_quick, doc_type, seller_id, commission_rate) values
  ('e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e74001', 'e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e70001', 'VICTA', true, 'order', 'e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e72001', 10);

create temp view _q as
  select * from quotes where id = 'e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e74001';
create temp view _sale as
  select * from sales where quote_id = 'e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e74001';
grant select on _q, _sale to authenticated;

-- ================================================================== owner
select set_config('request.jwt.claim.sub', 'e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e71001', true);
set local role authenticated;

select is((select freight_mode from _q), 'tbd', 'documento novo nasce com frete a combinar');
select is((select freight_value from _q), null, 'e sem valor de frete');

select throws_ok(
  $$ update quotes set freight_mode = 'charged' where id = 'e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e74001' $$,
  '23514', null, 'frete cobrado exige o valor'
);
select throws_ok(
  $$ update quotes set freight_mode = 'free', freight_value = 50 where id = 'e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e74001' $$,
  '23514', null, 'frete grátis não aceita valor'
);
select throws_ok(
  $$ update quotes set freight_mode = 'charged', freight_value = -1 where id = 'e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e74001' $$,
  '23514', null, 'valor de frete não pode ser negativo'
);
select throws_ok(
  $$ update quotes set freight_mode = 'pickup' where id = 'e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e74001' $$,
  '23514', null, 'modo de frete desconhecido é recusado'
);

select add_quick_quote_item('e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e74001', 'Vaso', 100, 10); -- 1000
update quotes set status = 'accepted', discount_kind = 'percent', discount_value = 10
where id = 'e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e74001'; -- 1000 - 10% = 900

select is((select total_amount from _sale), 900::numeric, 'frete a combinar não entra na venda');

update quotes set freight_mode = 'charged', freight_value = 80
where id = 'e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e74001';
select is(
  (select total_amount from _sale), 980::numeric,
  'frete cobrado soma na venda depois do desconto (o desconto não incide sobre ele)'
);
select is((select commission_base from _q), 900::numeric, 'a base da comissão não inclui o frete');
select is((select commission_amount from _q), 90::numeric, 'a comissão é calculada sem o frete');

update quotes set freight_mode = 'free', freight_value = null
where id = 'e7e7e7e7-e7e7-e7e7-e7e7-e7e7e7e74001';
select is((select total_amount from _sale), 900::numeric, 'frete grátis não soma na venda');

select * from finish();
rollback;
