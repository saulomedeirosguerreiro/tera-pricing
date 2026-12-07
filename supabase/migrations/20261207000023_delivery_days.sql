-- Prazo de entrega (dias úteis) informado à mão no orçamento/pedido, e se o trabalho depende de
-- arte. Vazio (null) = não aparece em lugar nenhum. Sem cálculo nem prazo mínimo.
alter table public.quotes
  add column delivery_days integer check (delivery_days > 0),
  add column has_artwork boolean not null default false;

comment on column public.quotes.delivery_days is
  'Prazo de entrega em dias úteis, digitado pelo usuário; null = não exibe.';
comment on column public.quotes.has_artwork is
  'Possui arte? Muda o texto do prazo de entrega (só vale com delivery_days preenchido).';
