# Orçamento / Pedido

Implementa a tela central do app — orçamentos e pedidos — que faltava mesmo depois das Fases
2a-2d. Fecha a pergunta em aberto deixada em `docs/04-motor-de-calculo.md` §6.3: como gravar
`cost_breakdown_snapshot` (que precisa do breakdown completo de custo) quando quem está montando
o item é um `operator`, que não pode ler `operation_profiles`.

## 1. Correção de segurança no schema (`20261206000017_quote_item_rpcs.sql`)

A RLS de `quote_items` herdada da Fase 1 (`20261206000013_rls_policies.sql`) deixava qualquer
membro inserir/atualizar a linha livremente com qualquer `cost_breakdown_snapshot` — inclusive um
`operator` escrevendo valores arbitrários, ou lendo o breakdown de custo de qualquer item pela
tabela base. Essa migration fecha isso:

- **`_compute_quote_for_item(product_id, quantity)`** — twin de `calculate_quote_tiers()` pra uma
  quantidade só, mas devolvendo também o breakdown por unidade (`material/waste/energy/machine/
labor/packaging/failure/taxes/guard/profit`). `calculate_quote_tiers()` foi reescrita pra chamar
  essa função em vez de duplicar a fórmula — uma fonte só pra formula, dois projetores diferentes
  do resultado (um seguro, um completo).
- **`add_quote_item(quote_id, product_id, quantity, custom_total?)`** — único jeito de inserir em
  `quote_items`. `SECURITY DEFINER`: quem lê o custo é a função, não quem chama, então um
  `operator` consegue adicionar um item sem nunca ler `operation_profiles`.
- **`set_quote_item_total(item_id, custom_total)`** — único jeito de atualizar `quote_items`.
  `custom_total = null` volta ao valor sugerido gravado no insert (o botão "↺" do esboço original).
- `quote_items_insert`/`quote_items_update` foram **removidas**; `quote_items_select` ficou
  **owner/admin-only** (a tabela base tem o breakdown de custo). `quote_items_delete` não mudou
  (qualquer membro remove um item — não vaza nada).
- **View `quote_item_lines`**: todas as colunas de `quote_items` exceto `cost_breakdown_snapshot`,
  liberada pra qualquer membro da empresa. É isso que a tela usa pra listar/exibir itens,
  **independente do papel** — um único caminho de leitura em vez de ramificar a UI como o
  simulador de produto faz.

## 1.1 Vulnerabilidade real encontrada e corrigida na revisão (`20261206000018_restrict_internal_helpers.sql`)

Ao revisar a migration acima, testei diretamente contra o stack local se `_compute_quote_for_item`
(o nome com `_` na frente só uma convenção de "privado", não uma restrição de verdade) estaria
mesmo bloqueado pra quem não é owner/admin. **Não estava**: logado como `operador@tera.demo`,
chamar `POST /rest/v1/rpc/_compute_quote_for_item` devolvia o breakdown completo de custo/margem
(`unit_cost`, `material`, `guard`, `profit`, etc.) pra qualquer produto da própria empresa —
exatamente o dado que todo o desenho de segurança desde a Fase 1 existe pra esconder desse papel.

Causa: o Postgres concede `EXECUTE` em toda função nova do schema `public` a `anon`/`authenticated`/
`service_role` automaticamente (o projeto Supabase já vem com
`alter default privileges in schema public grant execute on functions to anon, authenticated,
service_role` configurado) — nada tinha revogado isso pra essa função específica. Um primeiro
reflexo de corrigir com `revoke ... from public` **não resolveu** (confirmei de novo com o mesmo
ataque: continuou devolvendo os dados) porque a concessão é um GRANT explícito a esses três papéis,
não o default implícito de `PUBLIC`. A correção certa revoga explicitamente de `anon, authenticated`
(mantendo `service_role`, que já tem bypass de RLS em todo o resto do schema).

Testei também um "endurecimento" adicional em `next_quote_number()` (adicionar uma checagem de
`is_org_member()`), mas isso quebrou o `supabase db reset` — o `seed.sql` roda como SQL direto, sem
contexto de `auth.uid()`, então a checagem reprovava até a própria organização. Revertido; a
exposição de `next_quote_number()` fica registrada como um problema de integridade menor (alguém de
fora poderia gastar/saltar números de sequência de outra empresa, mas não lê nenhum dado sensível)
pra uma correção futura mais cuidadosa, em vez de arriscar outra regressão agora.

**Depois da correção**, repeti o ataque exato: `_compute_quote_for_item` agora devolve
`403 permission denied for function _compute_quote_for_item` pro `operator`, e o caminho legítimo
(`add_quote_item`, `calculate_quote_tiers`) continua funcionando normalmente (são `SECURITY DEFINER`,
então a chamada interna corre com o privilégio de quem é dono da função, não de quem chamou por
fora) — confirmado de novo por `curl` real contra a API local, não só pela suíte pgTAP.

**Lição pra daqui pra frente**: toda função `SECURITY DEFINER` pensada como "helper interno, nunca
chamado direto pelo cliente" precisa de um `revoke ... from anon, authenticated` explícito no mesmo
lugar em que é criada — um nome com `_` ou um comentário dizendo "privado" não bloqueia nada por si
só nesse projeto.

## 2. O que foi construído

- **Lista** (`/quotes`, `src/app/quotes/QuotesPage.tsx`): número (`YYYY-NNN`), cliente, tipo,
  status (badge), total (itens + modelagem, calculado com `src/lib/quotes/totals.ts`), link pra
  abrir.
- **Criação** (`/quotes/new`): escolhe um cliente existente ou cadastra um novo ali mesmo (a
  extensão pedida na Fase 1), define orçamento × pedido, cria a linha em `quotes` (gatilho já
  atribui `sequence_year`/`sequence_number`) e navega pra edição.
- **Edição** (`/quotes/:id`, `src/app/quotes/QuoteFormPage.tsx`):
  - Cliente (trocar/criar inline), contato do pedido, tipo.
  - **Itens**: adicionar (produto + quantidade → `add_quote_item`), editar total (→
    `set_quote_item_total`, com indicação "sugerido" e botão "↺"), remover.
  - Modelagem 3D (liga/desliga, por hora ou fechado, prazo, descrição) — direto na tabela `quotes`,
    sem RPC (não é dado de custo).
  - Condições: validade, pagamento, entrega, observações, mostrar imagens no PDF.
  - **Documento**: `src/app/quotes/QuoteDocument.tsx`, preview ao vivo na tela e fonte do "Baixar
    PDF" (`window.print()`), com logo/cores/dados da empresa dinâmicos (Fase 2b) em vez de
    hardcoded. `SHOW_LEAD_TIME` continua desligado (decisão da Fase 2b) — nenhum campo de prazo de
    entrega.
- **Impressão**: `AppLayout` e a coluna de edição ganharam `print:hidden`; só o documento aparece
  no PDF. `src/index.css` define `@page { size: A4; margin: 14mm }` dentro de `@media print`.

## 3. Correção à parte: dado sensível no seed da Fase 1

O seed de `customers`/`quotes` da Fase 1 usava o nome real de um dos clientes dos documentos
removidos na limpeza da Fase 0 (ver `docs/00-plano-de-arquitetura.md` §1, decisão nº4). Troquei por
um cliente fictício ("Estúdio Nimbus") em `supabase/seed.sql` — é só dado de desenvolvimento local,
nunca chegou a ser aplicado em produção, mas não deveria ter voltado.

**Revisão adicional:** achei outra ocorrência de nome real que escapou da limpeza da Fase 0 — outro
cliente dos mesmos documentos removidos tinha ficado em `docs/03-cadastros.md` e em
`src/lib/validation/customers.test.ts` desde a Fase 2c, **já enviados ao GitHub** nos commits
`4821841`/`d3cbcab`. Troquei por "Ateliê Nimbus" nos dois arquivos. Diferente do caso acima, esses
dois commits já estão no histórico público do repositório — ainda não reescrevi o histórico do Git
pra remover; isso fica pra confirmar com o usuário antes de fazer outro force-push.

## 4. Validação de verdade (stack local)

`supabase db reset` (aplica a migration) + `supabase test db` (48/48, incluindo os 15 testes novos
em `supabase/tests/database/quote_items_test.sql`) + verificação manual via `psql` direto no
container Postgres local (equivalente a `curl` na API REST — exercita exatamente a mesma RLS/RPC
que o PostgREST usaria), simulando `operator` via `set_config('request.jwt.claims', ...)`:

1. `add_quote_item` por um `operator` → `total_snapshot = 1705.00`, `unit_price_snapshot = 34.10`
   — bate exatamente com o fixture dourado (`docs/01-banco-de-dados.md` §9 /
   `docs/04-motor-de-calculo.md` §4).
2. O mesmo `operator` lendo `quote_items` (tabela base) direto → **0 linhas**.
3. O mesmo `operator` tentando `INSERT` direto em `quote_items` → bloqueado por RLS.
4. `set_quote_item_total(item, 20.00)` → total 20,00, `is_custom_total = true`;
   `set_quote_item_total(item, null)` → volta a 1705.00, `is_custom_total = false`.
5. `owner` lendo a tabela base → vê `cost_breakdown_snapshot` completo.
6. Usuário de outra empresa chamando `add_quote_item` num orçamento que não é dele → bloqueado.

`npm run lint` / `typecheck` / `test` (58/58) / `build` — todos passando.

## 5. Decisões tomadas sem perguntar

1. **Total na lista de orçamentos** inclui modelagem (via `lib/quotes/totals.ts`), não só a soma
   dos itens — mesma regra de `quoteData()` no esboço original.
2. **`payment_terms`/`delivery_terms`/`notes` de um orçamento novo** vêm de
   `organizations.default_payment_terms/default_delivery_terms/default_notes` (campos que a Fase 1
   já tinha criado pra isso) em vez de ficarem vazios.
3. **Remover item do orçamento** é um `DELETE` direto do cliente (RLS já liberava isso pra
   qualquer membro) — não precisou de RPC nova, só `add`/`set-total` lidam com custo.
4. **Documento mostra foto do produto** buscando `image_path` na lista de produtos já carregada
   pela tela (pro seletor de item), em vez de uma segunda consulta por item. A miniatura **não** vai
   como URL direta para o react-pdf: desde que o upload passou a gravar WebP (`fitImage()`), e o
   react-pdf só lê PNG/JPEG/SVG, a foto sumia do PDF enquanto continuava aparecendo na tela. Agora
   `quotePdfBlob()` resolve os caminhos das fotos dos itens (`quoteItemImagePaths()`, sem repetir o
   mesmo arquivo e vazio quando `show_images` está desligado) e converte cada uma com
   `pdfImageSrc(url, 128)` — 128 px porque a miniatura é desenhada a 28 pt. O `QuoteDocument` recebe
   o mapa `itemImages` por `image_path` e desenha só o que está nele; foto que não converteu vira o
   mesmo espaço vazio de um item sem foto, sem arriscar o documento inteiro. A logo da empresa
   continua indo como URL direta (os uploads de logo não passam pelo `fitImage`).
5. **Foto/logo do cliente no PDF e nas listas.** No bloco "Para" do PDF de orçamento e de pedido, a
   imagem do cadastro do cliente entra no lugar do círculo de iniciais (36 pt de altura e largura proporcional, até 96 pt, para uma logo larga continuar legível: `pdfImageBox()`); cliente sem imagem continua com as iniciais. É sempre a **foto atual** do cadastro,
   achada por `quote.customer_id` na lista de clientes já carregada: não há snapshot da imagem no
   orçamento, então um PDF antigo gerado de novo mostra a foto de hoje. Como o react-pdf só lê PNG
   e JPEG e uma imagem remota que falha derrubaria o documento, `quotePdfBlob()` passa a URL por
   `pdfImageSrc()` (`src/app/quotes/pdfImage.ts`), que baixa, reduz a 256 px e entrega um data URI
   PNG; qualquer falha devolve `null` e o PDF sai com as iniciais. Na lista de orçamentos/pedidos
   e nos orçamentos recentes do painel, o `Avatar` recebe a mesma foto (`customerImageUrls()`), e
   volta às iniciais se a imagem não carregar. Se o cadastro do cliente estiver com "Mostrar o
   nome ao lado da logo no PDF" desmarcado (`show_name_with_logo = false`), o nome some do bloco
   "Para" e fica só a logo com o contato. Sem logo, ou se ela falhar ao carregar, o nome aparece
   sempre: o documento nunca fica sem identificar o cliente.

## 6. Perguntas em aberto

1. Automação de `quotes.status` (marcar `expired` quando `validity_days` passar, ou `sent`/
   `accepted` por alguma ação do usuário) — mencionada como pendência desde a Fase 1
   (`docs/01-banco-de-dados.md` §10.3), ainda não implementada; hoje o status só muda se alguém
   editar a linha diretamente.
2. A lista de orçamentos (`QuotesPage`) busca o total de todos os orçamentos numa única consulta a
   `quote_item_lines` — funciona bem no volume esperado de uma pequena empresa, mas não teria
   paginação se a lista crescer muito.

## Acessórios e brindes no orçamento

**Acessório.** Entra pelo mesmo fluxo de qualquer produto (`AddItemSheet` → `QuantityStep` →
`add_quote_item`), com a quantidade informada ao adicionar. `add_quote_item()` grava
`cost_breakdown_snapshot = '{}'` para acessório, como nos itens do orçamento rápido. Na tela:

- o painel de materiais ignora acessórios (não aparecem como "item sem dados de filamento");
- o resumo de custo (`src/lib/quotes/costSummary.ts`) tira da receita e do lucro as linhas sem
  `unit_cost`, em vez de contá-las como 100% de lucro, e avisa quantas ficaram de fora. É a mesma
  regra de `marginOf` no dashboard;
- o PDF não mostra "Impressão 3D multicolor" na linha do acessório.

**Brinde.** É um item com desconto de 100% (`set_quote_item_discount(item, 'percent', 100)`), sem
coluna nova: `total_snapshot` fica zero e `list_total_snapshot` guarda o valor cheio. Como o total
do documento, a venda e a comissão somam `total_snapshot`, o brinde fica fora de todos eles. Vale
para qualquer item, não só acessórios. `isGift()` e `giftsValue()` ficam em
`src/lib/quotes/discount.ts`.

- **Tela:** "Marcar como brinde" no editor de desconto do item (`ItemDiscountSheet.tsx`); a linha
  ganha a etiqueta "Brinde" e o resumo mostra "Brindes (não cobrado)" com o valor cheio riscado.
- **PDF:** a linha mostra o preço unitário cheio e, na coluna Total, o valor riscado com "Brinde".
  Brindes e descontos ficam juntos no cartão **"Vantagens deste orçamento/pedido"**, à esquerda do
  resumo (`quoteBenefits()` em `src/lib/quotes/benefits.ts`, desenhado por `BenefitsCard` em
  `QuoteDocument.tsx`). Cada linha tem rótulo, explicação e valor: "Brindes" (valor cheio),
  "Desconto nos itens" (soma do que saiu do valor de lista, `itemDiscountsValue()`) e o desconto do
  documento, em reais, como "Desconto no orçamento" ou "Desconto no pedido". O cartão fecha com
  "Economia total" (brindes + descontos nos itens + desconto do documento). Sem nenhuma vantagem o
  cartão não aparece e o total encosta sozinho na direita. O orçamento e o pedido fecham a conta do
  mesmo jeito: a caixa "Total do orçamento"/"Total do pedido" sempre aparece, com o mesmo valor que
  o resumo da tela e a mensagem de WhatsApp mostram. O que o orçamento não tem é contagem de itens
  e unidades (as quantidades já estão na tabela, e somá-las misturava unidades vendidas com
  brindes). O verde do cartão é fixo, não a cor da marca.
- **WhatsApp:** o item sai com o valor riscado e "Brinde", mais a linha "Brindes (cortesia, não
  cobrado)".
- **Margem:** brinde de produto impresso mantém o custo com receita zero, então reduz o lucro do
  documento. Brinde de acessório não tem custo e não afeta a margem.

### Frete

`quotes.freight_mode` (migration `20261214000042_quote_freight.sql`): `tbd` (a combinar, o
padrão), `free` (grátis) ou `charged` (com valor, em `quotes.freight_value`; o check do banco só
aceita valor nesse modo).

- **Conta:** `total = (itens + modelagem − desconto) + frete`. O frete entra depois do desconto (o
  percentual não incide sobre ele) e é repasse de custo: fica fora da comissão e da margem.
  No app, `quoteTotal(..., discount, freight)` com `freightAmount(quote)`
  (`src/lib/quotes/totals.ts`); quem calcula comissão ou margem chama sem o frete
  (`commissionBaseOfQuote()`, `netTotal` no `QuoteEditor`). No banco, `_quote_total()` não mudou
  (é a base da comissão) e a venda vale `_quote_total() + _quote_freight()`
  (`_finance_sync_quote`). Os dois lados têm teste espelhado (`totals.test.ts` e
  `quote_freight_test.sql`).
- **Tela:** bloco "Entrega" do card "Cliente e condições" (`ConditionsCard.tsx`): Frete (A combinar
  | Grátis | Com valor), valor em R$, "Detalhes da entrega" (`delivery_terms`) e o prazo. Ao
  escolher Grátis ou Com valor, o texto padrão da empresa que fala de frete ("Retirada ou frete a
  combinar") é limpo para não contradizer; voltando para A combinar com o campo vazio, ele volta.
  Texto escrito à mão nunca é apagado (`deliveryTermsForFreight()` em `src/lib/quotes/delivery.ts`).
  O resumo lateral mostra a linha "Frete".
- **PDF:** Pagamento, Entrega e Validade são cartões cinza. O cartão "Entrega" reúne tudo: "Frete
  grátis" ou "Frete: R$ …", os detalhes da entrega e a frase do prazo. Documento salvo antes de o
  frete existir não mostra o padrão "frete a combinar" junto de um frete definido
  (`deliveryDetails()`). Frete grátis também entra no cartão de vantagens, sem valor (não soma na
  "Economia total"). A conta acima do total mostra Subtotal, Desconto e Frete sempre que há
  desconto de documento ou frete cobrado; sem nenhum dos dois sobra só a caixa do total.
- **WhatsApp:** linha "Frete: R$ …" ou "Frete grátis" antes do total.
