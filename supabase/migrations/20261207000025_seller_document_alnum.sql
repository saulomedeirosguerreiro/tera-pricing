-- CNPJ alfanumérico (IN RFB 2.229/2024, em vigor desde jul/2026): 12 caracteres 0–9/A–Z + 2
-- dígitos verificadores numéricos. sellers.document passa a aceitá-lo; CPF (11 dígitos) e CNPJ
-- numérico continuam válidos. Só troca o check, nenhum dado muda. Dígitos verificadores são
-- conferidos no app (src/lib/br.ts), como antes.
alter table sellers drop constraint sellers_document_check;
alter table sellers add constraint sellers_document_check
  check (document is null or document ~ '^([0-9]{11}|[0-9A-Z]{12}[0-9]{2})$');

comment on column sellers.document is
  'CPF (11 digits) or CNPJ (14 chars: 12 of 0-9/A-Z + 2 check digits), no punctuation, uppercase.';
