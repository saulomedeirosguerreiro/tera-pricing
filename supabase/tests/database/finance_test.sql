-- Módulo financeiro (20261209000033–35): defaults, order -> sale, installments with partial
-- payment, balances, transfers, commission as a payable, cancelled orders, owner/admin-only access
-- and org isolation. Self-contained, rolled back at the end.
-- Run with: supabase test db
begin;

create extension if not exists pgtap;

select * from no_plan();

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

-- ---------------------------------------------------------------- fixtures (as postgres)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f11001', 'authenticated', 'authenticated', 'owner-fin@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f11002', 'authenticated', 'authenticated', 'operator-fin@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f21001', 'authenticated', 'authenticated', 'owner-other-fin@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug) values
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f10001', 'Org Fin', 'org-fin-test'),
  ('f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f20001', 'Org Fin Other', 'org-fin-other-test');

insert into organization_members (organization_id, user_id, role) values
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f10001', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f11001', 'owner'),
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f10001', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f11002', 'operator'),
  ('f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f20001', 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f21001', 'owner');

insert into sellers (id, organization_id, name, default_commission_rate) values
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f12001', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f10001', 'Ana', 10);

-- 4001: order with a 10% seller. 4002: order without seller. 4003: order that never closes.
insert into quotes (id, organization_id, client_name_snapshot, is_quick, doc_type, seller_id, commission_rate) values
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f10001', 'IDACE', true, 'order', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f12001', 10),
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14002', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f10001', 'Cliente B', true, 'order', null, null),
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14003', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f10001', 'Cliente C', true, 'order', null, null);

select is(
  (select count(*)::int from financial_accounts
   where organization_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f10001' and is_default),
  1, 'a new organization starts with a default account'
);
select is(
  (select count(*)::int from financial_categories
   where organization_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f10001'),
  10, 'and the basic categories'
);

create temp view _acc as
  select * from financial_account_balances
  where organization_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f10001' and name = 'Caixa Principal';
create temp view _sale as
  select * from sale_summaries where quote_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001';
create temp view _com as
  select * from financial_entries where commission_quote_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001';
grant select on _acc, _sale, _com to authenticated;

-- ================================================================== owner
select set_config('request.jwt.claim.sub', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f11001', true);
set local role authenticated;

select add_quick_quote_item('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001', 'Sagrada Família', 14, 100); -- 1400
select add_quick_quote_item('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14002', 'Vaso', 100, 2);             -- 200
select add_quick_quote_item('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14003', 'Vaso', 100, 1);             -- 100

select is((select count(*)::int from _sale), 0, 'a draft order has no sale');

update quotes set status = 'accepted' where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001';
select is((select total_amount from _sale), 1400::numeric, 'accepted order -> sale with the order total');
select is((select customer_name_snapshot from _sale), 'IDACE', 'sale keeps the customer name');

select add_quick_quote_item('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001', 'Base', 14, 20); -- +280 = 1680
select is((select total_amount from _sale), 1680::numeric, 'a new item updates the sale total');
select is(
  (select payment_status from quote_payment_status where quote_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001'),
  'unpaid', 'nothing received yet'
);

update sales set total_amount = 1 where quote_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001';
select is((select total_amount from _sale), 1680::numeric, 'the total of an order sale cannot be typed');
select throws_like(
  $$ delete from sales where quote_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001' $$,
  '%cannot be deleted%', 'the sale of an order cannot be deleted'
);

-- installments: 840 received now + 840 later ----------------------------------------------------
select lives_ok(
  $$ select create_installments(
       jsonb_build_object(
         'organization_id', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f10001', 'direction', 'receivable',
         'sale_id', (select id from _sale)),
       jsonb_build_array(
         jsonb_build_object('amount', 840, 'due_date', '2026-12-07', 'paid', true,
                            'account_id', (select id from _acc), 'payment_method', 'pix'),
         jsonb_build_object('amount', 840, 'due_date', '2026-12-16'))) $$,
  'two installments, the first already received'
);

create temp view _inst as
  select * from financial_entries where sale_id = (select id from _sale) and origin = 'sale';

select is((select count(*)::int from _inst), 2, 'two receivables linked to the sale');
select is((select paid_amount from _inst where installment_number = 1), 840::numeric, 'first is paid');
select is((select settled_on from _inst where installment_number = 1), '2026-12-07'::date, 'on the payment date');
select is((select balance from _acc), 840::numeric, 'the account balance follows the payment');
select is((select received_amount from _sale), 840::numeric, 'sale: received');
select is((select receivable_open_amount from _sale), 840::numeric, 'sale: still to receive');
select is(
  (select payment_status from quote_payment_status where quote_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001'),
  'partial', 'order is partly paid'
);

-- partial payment of the second installment
insert into financial_transactions (organization_id, account_id, direction, amount, occurred_on, entry_id)
select organization_id, (select id from _acc), 'out', 300, '2026-12-10', id
from _inst where installment_number = 2;

select is((select paid_amount from _inst where installment_number = 2), 300::numeric, 'partial payment');
select is((select settled_on from _inst where installment_number = 2), null, 'not settled yet');
select is(
  (select direction from financial_transactions where amount = 300), 'in',
  'the payment direction follows the entry'
);

update financial_entries set paid_amount = 840 where sale_id = (select id from _sale);
select is((select paid_amount from _inst where installment_number = 2), 300::numeric, 'paid_amount cannot be typed');

select throws_like(
  $$ insert into financial_transactions (organization_id, account_id, direction, amount, occurred_on, entry_id)
     select organization_id, (select id from _acc), 'in', 600, '2026-12-11', id
     from _inst where installment_number = 2 $$,
  '%exceeds the open amount%', 'cannot receive more than what is open'
);
select throws_like(
  $$ update financial_entries set status = 'cancelled' where sale_id = (select id from _sale) and installment_number = 2 $$,
  '%cannot be cancelled%', 'an entry with payments cannot be cancelled'
);

insert into financial_transactions (organization_id, account_id, direction, amount, occurred_on, entry_id)
select organization_id, (select id from _acc), 'in', 540, '2026-12-16', id
from _inst where installment_number = 2;

select is((select settled_on from _inst where installment_number = 2), '2026-12-16'::date, 'settled by the last payment');
select is((select balance from _acc), 1680::numeric, 'balance = everything received');
select is(
  (select payment_status from quote_payment_status where quote_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001'),
  'paid', 'order is paid'
);

-- undo the last payment
delete from financial_transactions where amount = 540;
select is((select paid_amount from _inst where installment_number = 2), 300::numeric, 'undoing a payment reopens the entry');
select is((select settled_on from _inst where installment_number = 2), null, 'and clears the settlement date');

-- accounts and transfers ----------------------------------------------------------------------------
insert into financial_accounts (id, organization_id, name, kind, opening_balance) values
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f15001', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f10001', 'Banco', 'checking', 100);
update financial_accounts set opening_balance = 999 where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f15001';
select is(
  (select opening_balance from financial_accounts where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f15001'),
  100::numeric, 'the opening balance is fixed at creation'
);

select lives_ok(
  $$ select create_transfer((select id from _acc), 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f15001', 500, '2026-12-11', null) $$,
  'transfer between accounts'
);
select is((select balance from _acc), 640::numeric, 'origin account: 1140 − 500');
select is(
  (select balance from financial_account_balances where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f15001'),
  600::numeric, 'destination account: 100 + 500'
);
select throws_like(
  $$ update financial_transactions set amount = 1 where transfer_id is not null $$,
  '%transfers cannot be edited%', 'transfers cannot be edited'
);
delete from financial_transactions where transfer_id is not null and direction = 'in';
select is(
  (select count(*)::int from financial_transactions where transfer_id is not null), 0,
  'deleting one leg of a transfer deletes both'
);

update financial_accounts set is_default = true where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f15001';
select is(
  (select count(*)::int from financial_accounts where is_default), 1,
  'picking a new default account releases the previous one'
);
update financial_accounts set is_default = true where id = (select id from _acc);

select throws_ok(
  $$ delete from financial_accounts where id = (select id from _acc) $$,
  '23503', null, 'an account with transactions cannot be deleted'
);

-- commission as a payable ---------------------------------------------------------------------------
select is((select amount from _com), 168.00::numeric, 'pending commission -> payable (10% of 1680)');
select is((select direction from _com), 'payable', 'it is a payable');
select is((select sale_id from _com), (select id from _sale), 'linked to the sale');
select throws_like(
  $$ delete from financial_entries where commission_quote_id is not null $$,
  '%managed by the order%', 'the commission payable cannot be deleted by hand'
);
update financial_entries set amount = 1 where commission_quote_id is not null;
select is((select amount from _com), 168.00::numeric, 'nor have its amount typed');

select is(
  mark_commissions_paid(array['f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001'::uuid], '2026-12-12'),
  1, 'paying the commission'
);
select is(
  (select commission_status from quotes where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001'),
  'paid', 'marks the commission as paid'
);
select is((select settled_on from _com), '2026-12-12'::date, 'settles the payable');
select is((select balance from _acc), 972::numeric, 'and takes the money from the default account (1140 − 168)');
select is((select costs_paid_amount from _sale), 168::numeric, 'sale: costs paid');

select undo_commission_payment('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001');
select is(
  (select commission_status from quotes where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001'),
  'pending', 'undoing reopens the commission'
);
select is((select paid_amount from _com), 0::numeric, 'and the payable');
select is((select balance from _acc), 1140::numeric, 'and gives the money back');

-- paying the payable from "Contas a pagar" is the same thing
insert into financial_transactions (organization_id, account_id, direction, amount, occurred_on, entry_id)
select organization_id, 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f15001', 'out', 168, '2026-12-13', id from _com;
select is(
  (select commission_status from quotes where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001'),
  'paid', 'settling the payable marks the commission as paid'
);
select is(
  (select commission_paid_at from quotes where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001'),
  '2026-12-13'::date, 'on the payment date'
);

-- an order that leaves accepted ------------------------------------------------------------------------
update quotes set status = 'accepted' where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14003';
select is(
  (select count(*)::int from sales where quote_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14003'), 1,
  'order C accepted -> sale'
);
update quotes set status = 'sent' where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14003';
select is(
  (select count(*)::int from sales where quote_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14003'), 0,
  'leaving accepted with nothing planned or received removes the sale'
);

update quotes set status = 'cancelled' where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001';
select is((select status from _sale), 'cancelled', 'cancelling an order with money keeps the sale, cancelled');
select is((select received_amount from _sale), 1140::numeric, 'what was received stays on record');
select is(
  (select amount from _inst where installment_number = 2), 300::numeric,
  'a partly paid installment shrinks to what was paid'
);
select is(
  (select count(*)::int from quote_payment_status where quote_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001'),
  0, 'a cancelled sale has no payment status'
);
select throws_like(
  $$ select create_installments(
       jsonb_build_object('organization_id', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f10001',
                          'direction', 'receivable', 'sale_id', (select id from _sale)),
       jsonb_build_array(jsonb_build_object('amount', 10, 'due_date', '2026-12-20'))) $$,
  '%sale is cancelled%', 'no new receivables on a cancelled sale'
);

update quotes set status = 'accepted' where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14001';
select is((select status from _sale), 'active', 'accepting again reactivates the same sale');

-- deleting an order keeps the sale that has money, without the link
update quotes set status = 'accepted' where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14002';
select is(
  (select payment_status from quote_payment_status where quote_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14002'),
  'unpaid', 'order B has a sale'
);

-- ================================================================== operator
reset role;
select set_config('request.jwt.claim.sub', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f11002', true);
set local role authenticated;

select is((select count(*)::int from financial_accounts), 0, 'operator sees no accounts');
select is((select count(*)::int from sales), 0, 'no sales');
select is((select count(*)::int from financial_entries), 0, 'no entries');
select is((select count(*)::int from financial_transactions), 0, 'no transactions');
select is((select count(*)::int from sale_summaries), 0, 'no sale summaries');
select is(
  (select payment_status from quote_payment_status where quote_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14002'),
  'unpaid', 'but sees the payment status of an order'
);
select throws_ok(
  $$ insert into financial_accounts (organization_id, name) values ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f10001', 'X') $$,
  '42501', null, 'operator cannot create accounts'
);

-- the operator deletes order B: the sale had nothing, so it goes away with the order
delete from quotes where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f14002';

-- ================================================================== other organization
reset role;
select is(
  (select count(*)::int from sales where order_number_snapshot is not null and quote_id is null), 0,
  'deleting an order with an empty sale leaves nothing behind'
);
select set_config('request.jwt.claim.sub', 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f21001', true);
set local role authenticated;

select is((select count(*)::int from sales), 0, 'another organization sees no sales');
select is((select count(*)::int from financial_accounts), 1, 'only its own account');
select is((select count(*)::int from quote_payment_status), 0, 'and no payment status');
select throws_like(
  $$ insert into financial_transactions (organization_id, account_id, direction, amount)
     select 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f20001', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f15001', 'in', 10 $$,
  '%financial account not found%', 'cannot move money in another organization''s account'
);

reset role;
select * from finish();
rollback;
