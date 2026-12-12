-- Comprovantes (20261210000037): private bucket, owner/admin-only rows and objects, one owner per
-- attachment, organization consistency, closed days. Self-contained, rolled back at the end.
-- Run with: supabase test db
begin;

create extension if not exists pgtap;

select * from no_plan();

-- Billing (043) blocks writes of companies without a subscription; these tests are about
-- something else, so the companies they create are exempt (rolled back with the rest).
alter table organizations alter column billing_exempt set default true;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a71001', 'authenticated', 'authenticated', 'owner-att@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a71002', 'authenticated', 'authenticated', 'operator-att@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a81001', 'authenticated', 'authenticated', 'owner-other-att@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug) values
  ('a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001', 'Org Att', 'org-att-test'),
  ('a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a80001', 'Org Att Other', 'org-att-other-test');

insert into organization_members (organization_id, user_id, role) values
  ('a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a71001', 'owner'),
  ('a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a71002', 'operator'),
  ('a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a80001', 'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a81001', 'owner');

insert into financial_entries (id, organization_id, direction, amount, due_date, description) values
  ('a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a75001', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001', 'payable', 100, '2026-12-05', 'Aluguel'),
  ('a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a85001', 'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a80001', 'payable', 50, '2026-12-05', 'Outra empresa');
insert into financial_transactions (id, organization_id, account_id, direction, amount, occurred_on, entry_id)
select 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a76001', organization_id, id, 'out', 100, '2026-12-05',
       'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a75001'
from financial_accounts where organization_id = 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001';

select is((select public from storage.buckets where id = 'finance-docs'), false, 'the bucket is private');

-- ================================================================== owner
select set_config('request.jwt.claim.sub', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a71001', true);
set local role authenticated;

select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('finance-docs', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001/transaction/x/recibo.pdf', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a71001') $$,
  'owner can store a file under the organization folder'
);
select throws_like(
  $$ insert into storage.objects (bucket_id, name)
     values ('finance-docs', 'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a80001/transaction/x/recibo.pdf') $$,
  '%row-level security%', 'but not under another organization''s folder'
);

select lives_ok(
  $$ insert into financial_attachments (organization_id, transaction_id, storage_path, file_name, mime_type, size_bytes)
     values ('a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a76001',
             'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001/transaction/x/recibo.pdf', 'recibo.pdf', 'application/pdf', 1200) $$,
  'attaching a receipt to a payment'
);
select lives_ok(
  $$ insert into financial_attachments (organization_id, entry_id, storage_path, file_name, mime_type, size_bytes)
     values ('a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a75001',
             'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001/entry/x/boleto.pdf', 'boleto.pdf', 'application/pdf', 900) $$,
  'attaching a document to an entry'
);
select throws_like(
  $$ insert into financial_attachments (organization_id, entry_id, transaction_id, storage_path, file_name, mime_type, size_bytes)
     values ('a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a75001', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a76001',
             'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001/entry/x/dois.pdf', 'dois.pdf', 'application/pdf', 1) $$,
  '%financial_attachments_one_owner%', 'an attachment has exactly one owner'
);
select throws_like(
  $$ insert into financial_attachments (organization_id, entry_id, storage_path, file_name, mime_type, size_bytes)
     values ('a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001', 'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a85001',
             'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001/entry/x/alheio.pdf', 'alheio.pdf', 'application/pdf', 1) $$,
  '%target not found%', 'cannot attach to another organization''s entry'
);
select throws_like(
  $$ insert into financial_attachments (organization_id, entry_id, storage_path, file_name, mime_type, size_bytes)
     values ('a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a75001',
             'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a80001/entry/x/fora.pdf', 'fora.pdf', 'application/pdf', 1) $$,
  '%does not belong to the organization%', 'the file must sit under the organization folder'
);

-- closed day: receipts can be added, not removed
select close_cash_day('a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001', '2026-12-05');
select lives_ok(
  $$ insert into financial_attachments (organization_id, transaction_id, storage_path, file_name, mime_type, size_bytes)
     values ('a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a76001',
             'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001/transaction/x/depois.pdf', 'depois.pdf', 'application/pdf', 10) $$,
  'a receipt can be added to a movement of a closed day'
);
select throws_like(
  $$ delete from financial_attachments where file_name = 'recibo.pdf' $$,
  '%is closed%', 'but not removed from it'
);
select lives_ok(
  $$ delete from financial_attachments where file_name = 'boleto.pdf' $$,
  'the attachment of an entry can be removed'
);
select reopen_cash_day('a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001', '2026-12-05', 'teste');
select lives_ok(
  $$ delete from financial_transactions where id = 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a76001' $$,
  'deleting the movement'
);
select is((select count(*)::int from financial_attachments), 0, 'takes its attachments along');

insert into financial_attachments (organization_id, entry_id, storage_path, file_name, mime_type, size_bytes)
values ('a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a75001',
        'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001/entry/x/fica.pdf', 'fica.pdf', 'application/pdf', 5);

-- ================================================================== operator
reset role;
select set_config('request.jwt.claim.sub', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a71002', true);
set local role authenticated;

select is((select count(*)::int from financial_attachments), 0, 'operator cannot read attachments');
select is((select count(*)::int from storage.objects where bucket_id = 'finance-docs'), 0, 'nor the files');
select throws_like(
  $$ insert into storage.objects (bucket_id, name)
     values ('finance-docs', 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a70001/entry/x/op.pdf') $$,
  '%row-level security%', 'nor store one'
);

-- ================================================================== another organization
reset role;
select set_config('request.jwt.claim.sub', 'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a81001', true);
set local role authenticated;

select is((select count(*)::int from financial_attachments), 0, 'another organization sees no attachments');
select is((select count(*)::int from storage.objects where bucket_id = 'finance-docs'), 0, 'nor files');

reset role;
select * from finish();
rollback;
