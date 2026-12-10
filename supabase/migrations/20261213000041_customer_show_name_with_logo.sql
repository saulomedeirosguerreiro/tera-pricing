-- Nome do cliente ao lado da logo no PDF. Quando a logo do cliente já é o nome escrito (um
-- wordmark), o bloco "Para" do orçamento/pedido mostrava o nome duas vezes. A escolha é do
-- cadastro do cliente, não de cada documento: é uma característica da logo, marcada uma vez.
-- Nasce true para manter o comportamento atual; só tem efeito quando o cliente tem imagem.
-- As policies de RLS de customers já cobrem a coluna.

alter table customers
  add column show_name_with_logo boolean not null default true;

comment on column customers.show_name_with_logo is
  'false = a logo já traz o nome do cliente, então o PDF não repete o nome ao lado dela.';
