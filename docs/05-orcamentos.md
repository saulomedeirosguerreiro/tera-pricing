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

O seed de `customers`/`quotes` da Fase 1 usava o nome real de um cliente
("Victa Participações LTDA") que já tinha sido removido do histórico do Git na limpeza da Fase 0.
Troquei por um cliente fictício ("Estúdio Nimbus") em `supabase/seed.sql` — é só dado de
desenvolvimento local, nunca chegou a ser aplicado em produção, mas não deveria ter voltado.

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
   pela tela (pro seletor de item), em vez de uma segunda consulta por item.

## 6. Perguntas em aberto

1. Automação de `quotes.status` (marcar `expired` quando `validity_days` passar, ou `sent`/
   `accepted` por alguma ação do usuário) — mencionada como pendência desde a Fase 1
   (`docs/01-banco-de-dados.md` §10.3), ainda não implementada; hoje o status só muda se alguém
   editar a linha diretamente.
2. A lista de orçamentos (`QuotesPage`) busca o total de todos os orçamentos numa única consulta a
   `quote_item_lines` — funciona bem no volume esperado de uma pequena empresa, mas não teria
   paginação se a lista crescer muito.
