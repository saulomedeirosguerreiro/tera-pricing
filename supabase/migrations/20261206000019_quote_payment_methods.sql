-- quotes.payment_methods: which payment methods this specific quote/order accepts, shown as
-- badges on the PDF. Deliberately an open text[], not a CHECK-constrained enum: the UI offers 5
-- known presets (pix, boleto, bank_transfer, credit_card, debit_card) as toggleable badges, but
-- the user can also type a free-form custom method (e.g. "Permuta") — a CHECK would block that.
-- Default matches the preset badges that start active in the form: pix, boleto and bank_transfer.
alter table quotes
  add column payment_methods text[] not null default '{pix,boleto,bank_transfer}';

comment on column quotes.payment_methods is
  'Accepted payment methods for this quote, shown as badges on the PDF. Mixes known preset keys (pix/boleto/bank_transfer/credit_card/debit_card) with free-form custom labels the user adds in the form — intentionally not CHECK-constrained.';
