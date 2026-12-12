-- Recorrência (20261210000038): schedule dates, the 60-day window, idempotency, template changes
-- only reaching the untouched future, skips, pausing, deleting, owner/admin-only access and org
-- isolation. Dates are relative to today on purpose (the window is). Rolled back at the end.
-- Run with: supabase test db
begin;

create extension if not exists pgtap;

select * from no_plan();

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b71001', 'authenticated', 'authenticated', 'owner-rec@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b71002', 'authenticated', 'authenticated', 'operator-rec@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'b8b8b8b8-b8b8-b8b8-b8b8-b8b8b8b81001', 'authenticated', 'authenticated', 'owner-other-rec@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug) values
  ('b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001', 'Org Rec', 'org-rec-test'),
  ('b8b8b8b8-b8b8-b8b8-b8b8-b8b8b8b80001', 'Org Rec Other', 'org-rec-other-test');

insert into organization_members (organization_id, user_id, role) values
  ('b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001', 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b71001', 'owner'),
  ('b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001', 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b71002', 'operator'),
  ('b8b8b8b8-b8b8-b8b8-b8b8-b8b8b8b80001', 'b8b8b8b8-b8b8-b8b8-b8b8-b8b8b8b81001', 'owner');

create temp view _today as select (now() at time zone 'America/Sao_Paulo')::date as d;
create temp view _rent as
  select * from financial_entries
  where recurrence_id = 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79001' order by recurrence_date;
grant select on _today, _rent to authenticated;

-- ---------------------------------------------------------------- the schedule itself
select is(_recurrence_date('2026-01-31', 'monthly', 1), '2026-02-28'::date, 'the 31st falls on the last day of a short month');
select is(_recurrence_date('2026-01-31', 'monthly', 2), '2026-03-31'::date, 'and returns to the 31st');
select is(_recurrence_date('2026-12-09', 'weekly', 2), '2026-12-23'::date, 'weekly');
select is(_recurrence_date('2026-12-09', 'biweekly', 1), '2026-12-23'::date, 'biweekly');
select is(_recurrence_date('2026-12-09', 'quarterly', 1), '2027-03-09'::date, 'quarterly');
select is(_recurrence_date('2028-02-29', 'yearly', 1), '2029-02-28'::date, 'yearly from a leap day');

-- ================================================================== owner
select set_config('request.jwt.claim.sub', 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b71001', true);
set local role authenticated;

-- rent: monthly, first due date 10 days ago, no end
insert into financial_recurrences (id, organization_id, direction, description, counterparty_name, amount, frequency, start_date)
select 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79001', 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001',
       'payable', 'Aluguel', 'Imobiliária', 1500, 'monthly', d - 10 from _today;

select is((select count(*)::int from _rent), 3, 'creating the recurrence generates what falls in the next 60 days');
select is((select min(recurrence_date) from _rent), (select d - 10 from _today), 'starting at the first due date');
select is((select origin from _rent limit 1), 'recurring', 'generated entries are marked as recurring');
select is((select amount from _rent limit 1), 1500::numeric, 'with the template amount');
select is((select direction from _rent limit 1), 'payable', 'and direction');

select is(generate_recurring_entries('b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001'), 0, 'generating again creates nothing');
select is(
  generate_recurring_entries('b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001', (select d + 125 from _today)),
  2, 'a longer window creates the following ones'
);
select is((select count(*)::int from _rent), 5, 'five entries now');

-- moving a due date does not bring the occurrence back
update financial_entries set due_date = due_date + 3
where recurrence_id = 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79001'
  and recurrence_date = (select _recurrence_date(d - 10, 'monthly', 1) from _today);
select is(generate_recurring_entries('b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001'), 0, 'a moved due date is not generated again');

-- a deleted occurrence stays deleted
delete from financial_entries
where recurrence_id = 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79001'
  and recurrence_date = (select _recurrence_date(d - 10, 'monthly', 2) from _today);
select is((select count(*)::int from financial_recurrence_skips), 1, 'deleting a generated entry is remembered');
select is(generate_recurring_entries('b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001'), 0, 'and it is not generated again');

-- pay the second one (the first future one): a template change must not touch it
insert into financial_transactions (organization_id, account_id, direction, amount, entry_id)
select e.organization_id, a.id, 'out', 1500, e.id
from _rent e join financial_accounts a on a.organization_id = e.organization_id
where e.recurrence_date = (select _recurrence_date(d - 10, 'monthly', 1) from _today);

update financial_recurrences set amount = 1650 where id = 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79001';
select is((select amount from _rent where recurrence_date = (select d - 10 from _today)), 1500::numeric,
  'a new amount does not reach the past');
select is((select amount from _rent where recurrence_date = (select _recurrence_date(d - 10, 'monthly', 1) from _today)),
  1500::numeric, 'nor an entry already paid');
select is((select amount from _rent where recurrence_date = (select _recurrence_date(d - 10, 'monthly', 3) from _today)),
  1650::numeric, 'only the future still open');
select is((select count(*)::int from _rent), 4, 'and nothing is duplicated');

-- pausing removes the untouched future; resuming brings it back
update financial_recurrences set active = false where id = 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79001';
select is((select count(*)::int from _rent), 2, 'pausing keeps the past and the paid entry only');
select is(generate_recurring_entries('b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001'), 0, 'a paused recurrence generates nothing');
update financial_recurrences set active = true where id = 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79001';
select is((select count(*)::int from _rent), 2,
  'resuming generates the window again, minus the skipped occurrence');
select is((select count(*)::int from financial_recurrence_skips), 1, 'pausing is not skipping');

-- an end: 3 occurrences
insert into financial_recurrences (id, organization_id, direction, description, amount, frequency, start_date, max_occurrences)
select 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79002', 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001',
       'receivable', 'Mensalidade', 200, 'weekly', d, 3 from _today;
select is(
  (select count(*)::int from financial_entries where recurrence_id = 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79002'),
  3, 'a recurrence with 3 occurrences stops at 3'
);

-- an end date
insert into financial_recurrences (id, organization_id, direction, description, amount, frequency, start_date, end_date)
select 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79003', 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001',
       'payable', 'Curso', 90, 'weekly', d, d + 10 from _today;
select is(
  (select count(*)::int from financial_entries where recurrence_id = 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79003'),
  2, 'a recurrence with an end date stops at it'
);

-- far apart: at least the next one always exists
insert into financial_recurrences (id, organization_id, direction, description, amount, frequency, start_date)
select 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79004', 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001',
       'payable', 'IPTU', 800, 'yearly', d + 200 from _today;
select is(
  (select count(*)::int from financial_entries where recurrence_id = 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79004'),
  1, 'the next occurrence is generated even beyond the 60 days'
);
select is(generate_recurring_entries('b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001'), 0, 'and only that one');

-- changing the schedule rebuilds the untouched future
update financial_recurrences set frequency = 'biweekly' where id = 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79002';
select is(
  (select array_agg(recurrence_date order by recurrence_date) from financial_entries
   where recurrence_id = 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79002'),
  (select array[d, d + 14, d + 28] from _today),
  'a new frequency rebuilds the future entries'
);

-- deleting the recurrence: the untouched future goes, what happened stays
delete from financial_recurrences where id = 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b79001';
select is(
  (select count(*)::int from financial_entries where description = 'Aluguel'),
  2, 'deleting the recurrence keeps the past and the paid entry'
);
select is(
  (select count(*)::int from financial_entries where description = 'Aluguel' and recurrence_id is not null),
  0, 'now as ordinary entries'
);

select throws_like(
  $$ insert into financial_recurrences (organization_id, direction, description, amount, frequency, start_date, end_date, max_occurrences)
     values ('b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001', 'payable', 'x', 1, 'monthly', '2026-01-01', '2026-06-01', 3) $$,
  '%financial_recurrences_one_end%', 'a recurrence ends by date or by count, not both'
);

-- ================================================================== operator
reset role;
select set_config('request.jwt.claim.sub', 'b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b71002', true);
set local role authenticated;

select is((select count(*)::int from financial_recurrences), 0, 'operator cannot read recurrences');
select throws_like(
  $$ insert into financial_recurrences (organization_id, direction, description, amount, frequency, start_date)
     values ('b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001', 'payable', 'x', 1, 'monthly', '2026-01-01') $$,
  '%row-level security%', 'nor create one'
);
select is(generate_recurring_entries('b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001'), 0, 'and generating does nothing for them');

-- ================================================================== another organization
reset role;
select set_config('request.jwt.claim.sub', 'b8b8b8b8-b8b8-b8b8-b8b8-b8b8b8b81001', true);
set local role authenticated;

select is((select count(*)::int from financial_recurrences), 0, 'another organization sees no recurrences');
select is(generate_recurring_entries('b7b7b7b7-b7b7-b7b7-b7b7-b7b7b7b70001'), 0, 'and cannot generate for them');

reset role;
select * from finish();
rollback;
