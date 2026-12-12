-- Fechamento de caixa (20261210000036): snapshot per account, counted balance, closed days are
-- immutable, closing in order, reopening with a reason, owner/admin-only access and org isolation.
-- Self-contained, rolled back at the end. Run with: supabase test db
begin;

create extension if not exists pgtap;

select * from no_plan();

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

-- ---------------------------------------------------------------- fixtures (as postgres)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c11001', 'authenticated', 'authenticated', 'owner-cash@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c11002', 'authenticated', 'authenticated', 'operator-cash@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c21001', 'authenticated', 'authenticated', 'owner-other-cash@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', 'Org Cash', 'org-cash-test'),
  ('c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c20001', 'Org Cash Other', 'org-cash-other-test');

insert into organization_members (organization_id, user_id, role) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c11001', 'owner'),
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c11002', 'operator'),
  ('c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c20001', 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c21001', 'owner');

-- Accounts that already existed on the days under test.
update financial_accounts set created_at = '2026-11-01'
where organization_id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001';
insert into financial_accounts (id, organization_id, name, kind, opening_balance, created_at) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c13002', 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', 'Banco', 'checking', 1000, '2026-11-01');

create temp view _cash as
  select id from financial_accounts
  where organization_id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001' and name = 'Caixa Principal';
create temp view _day as
  select * from cash_day_summaries where organization_id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001';
create temp view _snap as
  select a.*, c.closing_date from cash_closing_accounts a join cash_closings c on c.id = a.closing_id
  where c.organization_id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001';
grant select on _cash, _day, _snap to authenticated;

select is(
  (select count(*)::int from financial_categories
   where organization_id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001' and system_key like 'adjustment_%'),
  2, 'every organization has the cash adjustment categories (in and out)'
);

-- ================================================================== owner
select set_config('request.jwt.claim.sub', 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c11001', true);
set local role authenticated;

-- 01/12: +500 cash. 02/12: +300 cash, −120 cash, transfer 200 cash -> bank.
insert into financial_transactions (organization_id, account_id, direction, amount, occurred_on, description)
select 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', id, 'in', 500, '2026-12-01', 'Venda 1' from _cash;
insert into financial_transactions (organization_id, account_id, direction, amount, occurred_on, description)
select 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', id, 'in', 300, '2026-12-02', 'Venda 2' from _cash;
insert into financial_transactions (organization_id, account_id, direction, amount, occurred_on, description)
select 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', id, 'out', 120, '2026-12-02', 'Filamento' from _cash;
select create_transfer((select id from _cash), 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c13002', 200, '2026-12-02');

select is((select status from _day where day = '2026-12-01'), 'pending', 'a past day with movement is pending');
select is((select total_in from _day where day = '2026-12-02'), 300::numeric, 'day totals leave transfers out (in)');
select is((select total_out from _day where day = '2026-12-02'), 120::numeric, 'day totals leave transfers out (out)');
select is((select transaction_count from _day where day = '2026-12-02'), 4, 'but every movement is counted');

select throws_like(
  $$ select close_cash_day('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', '2026-12-02') $$,
  '%earlier days pending%', 'days close in order'
);
select throws_like(
  $$ select close_cash_day('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', '2999-01-01') $$,
  '%future day%', 'a future day cannot be closed'
);

select lives_ok(
  $$ select close_cash_day('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', '2026-12-01') $$,
  'closing the first day, without counting'
);
select is((select status from _day where day = '2026-12-01'), 'closed', 'the day is closed');
select is((select expected_balance from _snap where closing_date = '2026-12-01' and account_name = 'Caixa Principal'),
  500::numeric, 'snapshot: cash ends the day with 500');
select is((select expected_balance from _snap where closing_date = '2026-12-01' and account_name = 'Banco'),
  1000::numeric, 'snapshot: an account without movement keeps its balance');
select is((select counted_balance from _snap where closing_date = '2026-12-01' and account_name = 'Banco'),
  null, 'counting is optional');

-- a closed day does not move
select throws_like(
  $$ insert into financial_transactions (organization_id, account_id, direction, amount, occurred_on)
     select 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', id, 'in', 10, '2026-12-01' from _cash $$,
  '%cash day 01/12/2026 is closed%', 'no new movement on a closed day'
);
select throws_like(
  $$ update financial_transactions set amount = 1 where description = 'Venda 1' $$,
  '%is closed%', 'no editing on a closed day'
);
select throws_like(
  $$ delete from financial_transactions where description = 'Venda 1' $$,
  '%is closed%', 'no deleting on a closed day'
);
select throws_like(
  $$ update financial_transactions set occurred_on = '2026-12-01' where description = 'Venda 2' $$,
  '%is closed%', 'a movement cannot be moved into a closed day'
);
select throws_like(
  $$ select create_transfer((select id from _cash), 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c13002', 5, '2026-12-01') $$,
  '%is closed%', 'no transfer on a closed day'
);
select throws_like(
  $$ select close_cash_day('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', '2026-12-01') $$,
  '%already closed%', 'a closed day cannot be closed again'
);

-- second day: counted balances, one with a difference
select throws_like(
  $$ select close_cash_day('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', '2026-12-02',
       jsonb_build_array(jsonb_build_object('account_id', (select id from _cash), 'counted_balance', 470))) $$,
  '%note is required%', 'a difference needs a note'
);
select lives_ok(
  $$ select close_cash_day('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', '2026-12-02',
       jsonb_build_array(
         jsonb_build_object('account_id', (select id from _cash), 'counted_balance', 470, 'note', 'Troco a menor'),
         jsonb_build_object('account_id', 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c13002', 'counted_balance', 1200))) $$,
  'closing with counted balances'
);
select is((select opening_balance from _snap where closing_date = '2026-12-02' and account_name = 'Caixa Principal'),
  500::numeric, 'the opening balance is the previous closing balance');
select is((select total_out from _snap where closing_date = '2026-12-02' and account_name = 'Caixa Principal'),
  320::numeric, 'per account, the transfer counts as out');
select is((select expected_balance from _snap where closing_date = '2026-12-02' and account_name = 'Caixa Principal'),
  480::numeric, 'expected: 500 + 300 − 120 − 200');
select is((select difference from _snap where closing_date = '2026-12-02' and account_name = 'Caixa Principal'),
  -10::numeric, 'difference: counted − expected');
select is((select difference from _snap where closing_date = '2026-12-02' and account_name = 'Banco'),
  0::numeric, 'bank matches');
select is((select total_in from cash_closings where closing_date = '2026-12-02'), 300::numeric,
  'the closing keeps the day total');

select throws_like(
  $$ insert into cash_closings (organization_id, closing_date)
     values ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', '2026-12-03') $$,
  '%row-level security%', 'closings are only written by close_cash_day'
);
update cash_closings set status = 'reopened' where closing_date = '2026-12-01';
select is((select status from cash_closings where closing_date = '2026-12-01'), 'closed',
  'a closing cannot be reopened by a direct update');

-- reopening
select throws_like(
  $$ select reopen_cash_day('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', '2026-12-01', '  ') $$,
  '%reason is required%', 'reopening needs a reason'
);
select is(
  reopen_cash_day('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', '2026-12-01', 'Venda lançada com valor errado'),
  2, 'reopening a day reopens the closed days after it'
);
select is((select status from _day where day = '2026-12-02'), 'pending', 'the later day is pending again');
select is((select reopen_reason from _day where day = '2026-12-01'), 'Venda lançada com valor errado',
  'the reason is kept');
select lives_ok(
  $$ update financial_transactions set amount = 550 where description = 'Venda 1' $$,
  'a reopened day can be edited'
);
select throws_like(
  $$ select reopen_cash_day('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', '2026-12-01', 'de novo') $$,
  '%is not closed%', 'only a closed day can be reopened'
);

-- closing the last day brings the earlier pending ones along
select lives_ok(
  $$ select close_cash_day('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', '2026-12-02', '[]'::jsonb, null, true) $$,
  'closing with p_close_earlier closes the pending days before it'
);
select is((select count(*)::int from _day where status = 'closed'), 2, 'both days are closed again');
select is((select expected_balance from _snap where closing_date = '2026-12-02' and account_name = 'Caixa Principal'),
  530::numeric, 'the snapshot was recomputed with the corrected value');
select is((select count(*)::int from _snap where closing_date = '2026-12-02'), 2,
  'and replaced, not duplicated');
select is((select counted_balance from _snap where closing_date = '2026-12-02' and account_name = 'Caixa Principal'),
  null, 'the old counted balance is gone');

-- settling an entry on a closed day is a movement too
insert into financial_entries (organization_id, direction, amount, due_date, description)
values ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', 'payable', 80, '2026-12-02', 'Internet');
select throws_like(
  $$ insert into financial_transactions (organization_id, account_id, direction, amount, occurred_on, entry_id)
     select e.organization_id, (select id from _cash), 'out', 80, '2026-12-02', e.id
     from financial_entries e where e.description = 'Internet' $$,
  '%is closed%', 'an entry cannot be settled on a closed day'
);
select lives_ok(
  $$ insert into financial_transactions (organization_id, account_id, direction, amount, occurred_on, entry_id)
     select e.organization_id, (select id from _cash), 'out', 80, '2026-12-03', e.id
     from financial_entries e where e.description = 'Internet' $$,
  'but it can on an open day'
);

-- ================================================================== operator
reset role;
select set_config('request.jwt.claim.sub', 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c11002', true);
set local role authenticated;

select is((select count(*)::int from cash_closings), 0, 'operator cannot read closings');
select is((select count(*)::int from cash_closing_accounts), 0, 'nor their snapshots');
select is((select count(*)::int from cash_day_summaries), 0, 'nor the day summaries');
select throws_like(
  $$ select close_cash_day('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', '2026-12-03') $$,
  '%not allowed%', 'operator cannot close a day'
);
select throws_like(
  $$ select reopen_cash_day('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', '2026-12-02', 'x') $$,
  '%not allowed%', 'operator cannot reopen a day'
);

-- ================================================================== another organization
reset role;
select set_config('request.jwt.claim.sub', 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c21001', true);
set local role authenticated;

select is((select count(*)::int from cash_closings), 0, 'another organization sees no closings');
select throws_like(
  $$ select reopen_cash_day('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c10001', '2026-12-02', 'x') $$,
  '%not allowed%', 'and cannot reopen them'
);

reset role;

select * from finish();
rollback;
