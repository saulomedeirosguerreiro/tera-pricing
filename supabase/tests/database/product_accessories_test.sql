-- Acessórios/embalagens (products.kind = 'accessory', migration 20261212000040): produto do
-- catálogo sem impressão, vendido por um preço fixo. Prova que o preço vem de sale_price (sem
-- modelo de operação, sem prazo), que a linha do orçamento não guarda custo (snapshot '{}', fica
-- fora da margem) e que o brinde (desconto de 100% no item) zera o total mantendo o valor cheio.
-- Self-contained fixtures, rolled back at the end.
-- Run with: supabase test db
begin;

create extension if not exists pgtap;

select plan(14);

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

-- ---------------------------------------------------------------- fixtures (as postgres, bypasses RLS)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'acacacac-acac-acac-acac-acacacac1001', 'authenticated', 'authenticated', 'owner-acc@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'acacacac-acac-acac-acac-acacacac1002', 'authenticated', 'authenticated', 'operator-acc@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug) values
  ('acacacac-acac-acac-acac-acacacac0001', 'Org Acessórios', 'org-accessories-test');

insert into organization_members (organization_id, user_id, role) values
  ('acacacac-acac-acac-acac-acacacac0001', 'acacacac-acac-acac-acac-acacacac1001', 'owner'),
  ('acacacac-acac-acac-acac-acacacac0001', 'acacacac-acac-acac-acac-acacacac1002', 'operator');

insert into operation_profiles (id, organization_id, name) values
  ('acacacac-acac-acac-acac-acacacac2001', 'acacacac-acac-acac-acac-acacacac0001', 'Padrão');

-- Acessório: sem modelo de operação, sem filamento, só o preço de venda.
insert into products (id, organization_id, name, kind, sale_price) values
  ('acacacac-acac-acac-acac-acacacac3001', 'acacacac-acac-acac-acac-acacacac0001', 'Caixa presente', 'accessory', 5);

-- ================================================================== regras de coerência da tabela
select throws_ok(
  $$ insert into products (organization_id, name, kind)
     values ('acacacac-acac-acac-acac-acacacac0001', 'Sem preço', 'accessory') $$,
  '23514', null,
  'acessório sem preço de venda é rejeitado'
);

select throws_ok(
  $$ insert into products (organization_id, name, kind)
     values ('acacacac-acac-acac-acac-acacacac0001', 'Sem modelo', 'print') $$,
  '23514', null,
  'produto impresso sem modelo de operação é rejeitado'
);

select throws_ok(
  $$ insert into products (organization_id, name, kind, sale_price)
     values ('acacacac-acac-acac-acac-acacacac0001', 'Negativo', 'accessory', -1) $$,
  '23514', null,
  'preço de venda negativo é rejeitado'
);

-- ================================================================== operador: preço e item
select set_config('request.jwt.claim.sub', 'acacacac-acac-acac-acac-acacacac1002', true);
set local role authenticated;

insert into quotes (id, organization_id, client_name_snapshot, client_contact, doc_type, status)
values ('acacacac-acac-acac-acac-acacacac4001', 'acacacac-acac-acac-acac-acacacac0001', 'Cliente de teste', '', 'quote', 'draft');

select is(
  (select price from calculate_quote_tiers('acacacac-acac-acac-acac-acacacac3001', array[500])),
  5::numeric,
  'preço do acessório é o sale_price, sem motor de cálculo'
);

select is(
  (select total from calculate_quote_tiers('acacacac-acac-acac-acac-acacacac3001', array[500])),
  2500::numeric,
  'total do acessório é preço × quantidade'
);

select is(
  (select hours + days from calculate_quote_tiers('acacacac-acac-acac-acac-acacacac3001', array[500])),
  0::numeric,
  'acessório não tem tempo de produção'
);

select is(
  (select cardinality(warnings) + cardinality(errors)
   from calculate_quote_tiers('acacacac-acac-acac-acac-acacacac3001', array[500])),
  0,
  'acessório não gera avisos nem erros (nada de aviso de trocas de filamento)'
);

select is(
  (select retail from calculate_quote_tiers('acacacac-acac-acac-acac-acacacac3001', array[500])),
  null::numeric,
  'acessório não tem preço de revenda sugerido'
);

select lives_ok(
  $$ select add_quote_item('acacacac-acac-acac-acac-acacacac4001', 'acacacac-acac-acac-acac-acacacac3001', 500) $$,
  'operador adiciona o acessório ao orçamento'
);

select is(
  (select total_snapshot from quote_item_lines where quote_id = 'acacacac-acac-acac-acac-acacacac4001'),
  2500::numeric,
  'a linha grava o total de 500 × R$ 5,00'
);

-- ================================================================== brinde: 100% de desconto no item
select lives_ok(
  $$ select set_quote_item_discount(
       (select id from quote_item_lines where quote_id = 'acacacac-acac-acac-acac-acacacac4001'),
       'percent', 100) $$,
  'operador marca o item como brinde (desconto de 100%)'
);

select is(
  (select total_snapshot from quote_item_lines where quote_id = 'acacacac-acac-acac-acac-acacacac4001'),
  0::numeric,
  'brinde não entra no total: total_snapshot = 0'
);

select is(
  (select list_total_snapshot from quote_item_lines where quote_id = 'acacacac-acac-acac-acac-acacacac4001'),
  2500::numeric,
  'brinde mantém o valor cheio em list_total_snapshot, para aparecer no documento'
);

reset role;

-- ================================================================== dono: linha sem custo
select set_config('request.jwt.claim.sub', 'acacacac-acac-acac-acac-acacacac1001', true);
set local role authenticated;

select is(
  (select cost_breakdown_snapshot from quote_items where quote_id = 'acacacac-acac-acac-acac-acacacac4001'),
  '{}'::jsonb,
  'acessório não grava custo: snapshot vazio, fica fora da margem'
);

reset role;

select * from finish();

rollback;
