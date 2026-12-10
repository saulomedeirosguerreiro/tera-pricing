# Fase 2d — Motor de cálculo e simulador

Porta o motor de cálculo (`Calc` do esboço original) como funções puras em TypeScript, com testes
que reproduzem os números exatos do esboço, e resolve a pergunta de arquitetura que já tinha
aparecido em `docs/01-banco-de-dados.md` §10.1 e `docs/03-cadastros.md` §4.1: como um `operator`
vê o preço sugerido sem poder ler `operation_profiles` (dado de custo/margem, owner/admin-only).

## 1. Duas implementações da mesma fórmula, de propósito

- **`src/lib/calc/`** (`parseTime`, `roundUp`, `tiers`/`defaultSelectedQuantity`, `base`, `plate`,
  `quote`) — porte literal do `Calc` do esboço (`docs/esboco-original.html:217-329,443`), só
  trocando nomes de campo pelos do schema (ver tabela na seção 3). Roda **no cliente**, usado por
  `owner`/`admin`, que já leem `operation_profiles`/`product_filaments` via RLS normal — exatamente
  como no esboço original (single-user).
- **`calculate_quote_tiers(p_product_id, p_quantities)`** (`supabase/migrations/20261206000016_calculate_quote_tiers.sql`,
  plpgsql, `SECURITY DEFINER`, `search_path` fixo) — gêmea em SQL da mesma fórmula, para `operator`,
  que não pode ler `operation_profiles`. A função lê os dados de custo com privilégio de
  `SECURITY DEFINER` (depois de confirmar `is_org_member()` do produto, pra nunca vazar entre
  empresas) e devolve **só** os campos seguros por quantidade: `quantity, price, total, retail,
per_plate, plates, hours, days, waste_pct, warnings, errors`. **Nunca** `unit_cost`, `break_even`,
  o breakdown por unidade (`parts`), `guard`, `profit`, `profit_pct`, `profit_on_cost` ou
  `cost_guard` — são exatamente os campos que o RLS já bloqueia em `operation_profiles`. Qualquer
  coluna nova nessa função deve ser checada contra essa lista antes de ser adicionada.

As duas são cobertas por testes com os **mesmos fixtures** (dois produtos reais do esboço, mesmas
quantidades) — ver seção 4 — para nunca ficarem dessincronizadas.

## 2. Painel "Simulador" (`src/app/products/ProductSimulator.tsx`)

Na tela de produto, ao lado do formulário: card de preço sugerido com seletor de quantidade (faixas
de `organizations.quantity_tiers`, padrão 50 un se estiver nas faixas, senão a faixa do meio — porte
de `defaultSelectedQuantity`), tabela B2B por quantidade, e medidor de desperdício.

- `owner`/`admin` (`OwnerSimulator`): chama `getOperationProfile()` + roda `quote()` no cliente —
  vê também o breakdown completo ("como o preço é montado", custo por unidade, lucro por unidade,
  preço mínimo/break-even), igual ao esboço original.
- `operator` (`OperatorSimulator`): chama `calculateQuoteTiers()` — vê preço, total, revenda
  sugerida e prazo, mas nenhum campo de custo/margem chega nunca pela rede (não é só escondido na
  UI: o payload da RPC já não contém esses campos).

## 3. Mapeamento de nomes (esboço → schema)

| Esboço (`index.html`)                                                    | Schema (Fase 1)                                                                                                                                            |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `p.unitsInSlice`                                                         | `products.units_in_slice`                                                                                                                                  |
| `p.maxPerPlate`                                                          | `products.max_per_plate` (nullable)                                                                                                                        |
| `p.time` / `p.prep` (texto, parseado em runtime)                         | `products.slice_time_minutes` / `prep_time_minutes` (colunas `GENERATED`, já em minutos — o motor de produção usa os minutos prontos, não reparseia texto) |
| `p.changes`                                                              | `products.color_changes`                                                                                                                                   |
| `p.postMin`                                                              | `products.post_processing_min`                                                                                                                             |
| `p.pack`                                                                 | `products.packaging_cost`                                                                                                                                  |
| `f.model/support/purge/tower/price`                                      | `product_filaments.model_grams/support_grams/purge_grams/tower_grams/price_per_kg`                                                                         |
| `s.filPrice`                                                             | `operation_profiles.filament_price_kg`                                                                                                                     |
| `s.kwh` / `s.watts`                                                      | `kwh_price` / `printer_watts`                                                                                                                              |
| `s.printerPrice` / `s.lifeHours` / `s.maintHour` / `s.swapSec`           | `printer_price` / `printer_life_hours` / `maintenance_hour` / `swap_seconds`                                                                               |
| `s.laborRate` / `s.plateSetupMin` / `s.orderSetupMin` / `s.failRate`     | `labor_rate_hour` / `plate_setup_min` / `order_setup_min` / `fail_rate_pct`                                                                                |
| `s.priceMode` / `s.guardPct` / `s.profitPct` / `s.taxOnTop` / `s.margin` | `price_mode` / `guard_pct` / `profit_pct` / `tax_on_top` / `margin_pct`                                                                                    |
| `s.tax` / `s.fees` / `s.commission` / `s.round` / `s.resellerMarkup`     | `tax_pct` / `fees_pct` / `commission_pct` / `round_step` / `reseller_markup`                                                                               |
| `s.machines` / `s.hoursPerDay`                                           | `machines` / `hours_per_day`                                                                                                                               |
| `settings.tiers`                                                         | `organizations.quantity_tiers`                                                                                                                             |

## 4. Testes

- **TS (Vitest, `src/lib/calc/calc.test.ts`)**: `parseTime`, `roundUp`, `tiers`/`defaultSelectedQuantity`
  isolados; `quote()` para "Modelo 5 cm" × 50 un reproduzindo **exatamente** o fixture gravado à mão
  na Fase 1 (`supabase/seed.sql` / `docs/01-banco-de-dados.md` §9: `unitCost≈R$12,615435`,
  preço `R$34,10`, total `R$1.705,00`, incluindo o breakdown por unidade completo); "Modelo 12 cm"
  × 1 un com um fixture calculado independentemente; modo margem única; e o aviso de trocas de cor
  excedendo o tempo de fatiamento. 46 testes no total do projeto, todos passando.
- **pgTAP (`supabase/tests/database/calculate_quote_tiers_test.sql`)**: compara a saída numérica da
  RPC com os mesmos fixtures. 33 testes no total do projeto (banco), todos passando
  (`supabase test db`).

## 5. Como verificar

```bash
supabase db reset        # aplica a migration 20261206000016 + seed
supabase test db         # 33/33 — inclui calculate_quote_tiers_test.sql
npm test                 # 46/46 — inclui calc.test.ts
```

## 6. Perguntas em aberto para a próxima fase (tela de orçamento/pedido)

1. A tela de orçamento precisa do preço sugerido por item (produto × quantidade) para qualquer
   papel — provavelmente vai reusar `calculateQuoteTiers()` (ou uma variante de quantidade única)
   para `operator`, e `quote()` local para `owner`/`admin`, do mesmo jeito que o simulador.
2. O cliente pode ser vinculado a um orçamento (tabela `customers`, Fase 1) ou criado inline — a
   tela ainda não existe; é o próximo passo natural depois do motor de cálculo.
3. `quote_items.cost_breakdown_snapshot` (Fase 1) espera o shape completo de `CalcQuoteResult`
   (incluindo `parts`) — ao gravar um item de orçamento, isso só pode ser montado no caminho
   `owner`/`admin` (que tem o breakdown) ou precisa de uma RPC de **escrita** que grave o snapshot
   a partir do cálculo "seguro" feito no servidor; decidir isso na próxima fase.

## Acessórios: atalho no motor (`20261212000040_product_accessories.sql`)

Produtos com `kind = 'accessory'` não passam pela fórmula. `_compute_quote_for_item()` sai cedo com
`price = sale_price`, `total = price × quantidade`, `hours = 0`, `days = 0`, `retail = null`, sem
avisos nem erros, e com todos os campos de custo nulos. `calculate_quote_tiers()` não mudou: só
projeta esse resultado.

Não existe gêmea em TypeScript para esse atalho, de propósito. O cliente nunca roda `quote()` para
acessório: a lista de produtos lê `sale_price` direto (`productsData.ts`) e a página do acessório
não tem simulador.

Sem esse atalho, um produto com gramas e tempo zerados ainda somaria a mão de obra fixa do modelo
(`plate_setup_min + order_setup_min`) e a taxa de falhas, e geraria um aviso de "trocas de
filamento" sem sentido.
