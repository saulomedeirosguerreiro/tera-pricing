-- Demo data for local development: one organization ("Tera" — the original sketch's own
-- company), its owner/operator users, the default operation profile (left at its DEFAULT_SETTINGS
-- column defaults, matching index.html:332-345), the two real products from the sketch
-- (index.html:362-369) and one example customer + quote.
--
-- auth.users rows are inserted directly (standard pattern for local Supabase seeds) since
-- organization_members.user_id references auth.users(id).

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated',
   'owner@tera.demo', crypt('demo-password', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated',
   'operador@tera.demo', crypt('demo-password', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');

insert into organizations (id, name, slug, doc_email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Tera', 'tera', 'contato@tera.demo');

insert into organization_members (organization_id, user_id, role) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('aaaaaaaa-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'operator');

-- Left at column defaults on purpose: those defaults already are DEFAULT_SETTINGS from
-- index.html, so re-typing them here would just be a second place for them to go stale.
insert into operation_profiles (id, organization_id, name) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Padrão');

insert into products (id, organization_id, operation_profile_id, name, slice_time_raw, prep_time_raw, color_changes, post_processing_min, packaging_cost) values
  ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001',
   'Modelo 5 cm', '4h53m', '7m16s', 134, 5, 1.50),
  ('cccccccc-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001',
   'Modelo 12 cm', '11h59m', '6m16s + 15m37s', 335, 10, 3.00);

insert into product_filaments (product_id, position, color_hex, model_grams, support_grams, purge_grams, tower_grams) values
  ('cccccccc-0000-0000-0000-000000000001', 0, '#F2A33A', 3.82, 2.12, 24.45, 8.99),
  ('cccccccc-0000-0000-0000-000000000001', 1, '#4A2A12', 0.13, 0.13, 6.89, 1.26),
  ('cccccccc-0000-0000-0000-000000000001', 2, '#3E7A2C', 1.07, 0.50, 11.64, 2.47),
  ('cccccccc-0000-0000-0000-000000000001', 3, '#FFFFFF', 0.04, 0.01, 9.15, 0.67),
  ('cccccccc-0000-0000-0000-000000000002', 0, '#C8965A', 26.77, 14.10, 39.28, 0),
  ('cccccccc-0000-0000-0000-000000000002', 1, '#8A5A1E', 1.06, 0.49, 8.22, 0),
  ('cccccccc-0000-0000-0000-000000000002', 2, '#19C23A', 10.11, 3.25, 28.52, 0),
  ('cccccccc-0000-0000-0000-000000000002', 3, '#FFFFFF', 0.78, 0.98, 31.57, 0);

-- Fictional customer — never reuse a real client's name/contact here (this repo's git history
-- was deliberately scrubbed of real client data during Fase 0; seed data must stay fictional).
insert into customers (id, organization_id, name, contact) values
  ('dddddddd-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Estúdio Nimbus', 'financeiro@nimbus.demo');

-- One seed quote for "Modelo 5 cm" × 50 un, under the Padrão profile's defaults. The snapshot
-- values below were hand-computed against quote() (same formula as src/lib/calc/quote.ts) rather
-- than invented, so they also work as a golden fixture for the test suite. Every unit is priced
-- on its own (no plate-sharing of waste/setup time), so these numbers are the same whether the
-- order is 1 unit or 500:
--   unitCost ≈ 41.821944, price = R$100,40 (rounded up to the 0.10 step), total = R$5.020,00.
insert into quotes (id, organization_id, customer_id, client_name_snapshot, client_contact, doc_type, status, validity_days, payment_terms, delivery_terms, created_by) values
  ('eeeeeeee-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000001',
   'Estúdio Nimbus', 'financeiro@nimbus.demo', 'quote', 'sent', 15,
   '50% na confirmação do pedido e 50% na entrega', 'Retirada ou frete a combinar', '11111111-1111-1111-1111-111111111111');

insert into quote_items (quote_id, product_id, product_name_snapshot, quantity, unit_price_snapshot, total_snapshot, is_custom_total, suggested_total_snapshot, cost_breakdown_snapshot) values
  ('eeeeeeee-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'Modelo 5 cm', 50, 100.40, 5020.00, false, 5020.00,
   '{"material":0.9384,"waste":7.8624,"energy":0.5567,"machine":8.464444,"labor":22.5,"packaging":1.5,"failure":0,"taxes":6.024,"guard":8.364389,"profit":44.189667}'::jsonb);
