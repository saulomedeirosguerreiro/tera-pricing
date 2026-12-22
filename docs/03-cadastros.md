# Fase 2c — Cadastros: modelos de operação, produtos e clientes

Implementa as telas de CRUD de dados-mestre sobre o schema já existente desde a Fase 1
(`operation_profiles`, `products`, `product_filaments`, `customers`, view
`operation_profile_options`) e a infraestrutura de auth/organização/Storage da Fase 2b. Nenhuma
migration nova foi necessária — é só aplicação por cima do que já existia. O motor de cálculo e o
painel de resultados (preço sugerido, tabela B2B, gráfico) continuam fora de escopo: dependem do
motor de cálculo em TypeScript, que é a Fase 2d.

## 1. O que foi adicionado

- **Modelos de operação** (`src/app/settings/OperationProfilesSection.tsx`), dentro de
  Configurações, visível só a `owner`/`admin`: abas de perfil, criar/duplicar/excluir (excluir
  reatribui os produtos do perfil para outro antes de remover, já que `products.operation_profile_id`
  é `ON DELETE RESTRICT`), e o formulário completo (material/energia, máquina, mão de obra e
  perdas, lucro — cascata ou margem única —, preço de venda), replicando os campos e textos de
  ajuda de `renderSettings()` em `docs/esboco-original.html`.
- **Empresa e orçamento** (`src/app/settings/CompanySection.tsx`), mesmo gate owner/admin:
  `organizations.name`/`default_model_rate`/`quantity_tiers`/`doc_cnpj`/`doc_phone`/`doc_email`/`doc_city`
  — os campos "valem para todos os modelos" e "dados da empresa" do esboço original, que ficam na
  tabela `organizations`, não em `operation_profiles`.
- **Produtos** (`src/app/products/ProductsPage.tsx` + `ProductFormPage.tsx`, rotas `/products`,
  `/products/new`, `/products/:id`): lista, criar/editar/duplicar/excluir, foto, seletor de modelo
  de operação, tabela de filamentos por cor (`useFieldArray`), tempo total/preparação, trocas,
  unidades no fatiamento, máximo por mesa, pós-processamento, embalagem.
- **Clientes** (`src/app/customers/CustomersPage.tsx`, rota nova `/customers` — não existe no
  esboço original, é a extensão pedida pelo usuário na Fase 1): lista + formulário simples
  (nome, contato, foto), mestre-detalhe numa página só.
- Nav da aplicação (`AppLayout.tsx`) ganhou "Clientes" e o item antigo "Custos da operação" foi
  renomeado para "Configurações" (a página já reúne Marca, Modelos de operação, Empresa e Equipe,
  não só custos).

## 2. Decisões tomadas sem perguntar

1. **Seletor de modelo de operação sempre usa `operation_profile_options`**, nunca
   `operation_profiles`, independente do papel de quem está logado — assim o mesmo componente
   funciona para `operator` sem precisar de lógica de permissão duplicada na UI (o RLS já nega
   `operation_profiles` para quem não é owner/admin).
2. **Placeholder de preço do filamento na linha da tabela não mostra o número real do perfil.**
   O esboço original mostrava o preço padrão do perfil como placeholder (`placeholder="${s.filPrice}"`)
   porque era single-user. Como `operator` não pode ler `filament_price_kg` (é dado de custo), o
   placeholder agora é um texto genérico ("Vazio usa o preço padrão do modelo de operação") em vez
   do valor numérico — evitaria vazar custo para quem não deveria ver.
3. **Produto novo precisa ser salvo antes de receber foto.** Como o caminho no Storage usa o id do
   produto (`<org_id>/products/<id>-<timestamp>.<ext>`), não dá para subir a imagem antes de o
   registro existir. Ao criar um produto, o formulário navega para a tela de edição dele
   (`/products/:id`) para então permitir o upload. O sufixo de timestamp é o mesmo recurso do
   cliente: nome novo a cada envio para a foto trocada não continuar antiga no cache do navegador
   e do CDN (um caminho fixo sobrescrito devolve a mesma URL pública, e a imagem velha fica).
   Trocar a foto apaga o arquivo anterior, e excluir o produto apaga a foto. Antes do envio,
   `fitImage()` (`src/lib/images.ts`) reduz a imagem como no cadastro de clientes. A logo da
   empresa (`<org_id>/logo/logo-<timestamp>.<ext>`) segue a mesma regra — o arquivo tem de
   continuar na pasta `logo/`, que é o segmento usado pela policy para restringir a escrita a
   `owner`/`admin`.

   **Cliente segue o padrão do vendedor** (`src/lib/api/customers.ts`, `CustomerForm.tsx`): a foto
   ou logo pode ser escolhida já no "Novo cliente" (fica como prévia e sobe logo depois de o
   cliente ser criado; se o envio falhar, o cliente fica salvo e a foto pode ser reenviada). O
   arquivo vai para `<org_id>/customers/<id>-<timestamp>.<ext>`: um nome novo a cada envio evita
   que a foto trocada continue antiga no cache. Trocar ou remover a foto apaga o arquivo anterior,
   e excluir o cliente apaga a foto. Antes do envio, `fitImage()` (`src/lib/images.ts`) reduz a
   imagem para até 512 px **sem cortar** (logo larga continua inteira); SVG sobe como está. A
   imagem aparece na tela de Clientes, na lista de orçamentos e pedidos, nos orçamentos recentes
   do painel e no PDF (ver `docs/05-orcamentos.md`). Nesses avatares o `Avatar` usa `fit="contain"`:
   a logo aparece inteira num quadro branco, em vez de ser cortada para preencher (o corte,
   `cover`, continua valendo para a foto do vendedor, que já sobe quadrada).

   **Nome ao lado da logo no PDF** (`customers.show_name_with_logo`, migration
   `20261213000041`, padrão `true`): quando a logo do cliente já é o nome escrito, o bloco "Para"
   do PDF mostraria o nome duas vezes. O formulário tem a caixa "Mostrar o nome ao lado da logo no
   PDF", que só aparece quando o cliente tem imagem; desmarcada, o PDF mostra só a logo (e o
   contato). É uma opção do cadastro, não de cada orçamento, porque é uma característica da logo.

4. **Zod + números do React Hook Form**: os schemas usam `z.number()` puro (não `z.coerce.number()`
   nem `z.preprocess`) em todo campo numérico, e a conversão de string→número (ou string vazia→`null`
   nos campos opcionais como `max_per_plate`/`price_per_kg`/`contact`) acontece no lado do formulário
   via `setValueAs`, não dentro do schema. Com `z.coerce`, o tipo de _entrada_ do campo no Zod é
   `unknown` enquanto o de _saída_ é `number`, e isso quebra a inferência de tipos do
   `zodResolver` contra `useForm<T>()` — é um erro de TypeScript real (`tsc` não compila), não um
   lint nit. Documentado como comentário no topo de cada arquivo de validação afetado.
5. **Exclusão de perfil/duplicação de perfil ou produto não usa uma RPC nova** — são 2-3 chamadas
   sequenciais da API (reatribuir produtos → excluir perfil; ou inserir cópia → inserir filamentos
   copiados). Não é atômico entre as chamadas, mas o risco é baixo (ação administrativa pontual,
   sem concorrência esperada) e evita introduzir mais uma função `SECURITY DEFINER` só para isso.

## 3. Como foi validado (contra o stack local, via `curl` direto na API)

1. Perfil "Padrão" já existe ao criar a empresa (via `create_organization_with_owner` da Fase 1);
   criado um segundo perfil ("Impressora 2") com os defaults certos.
2. Produto "Modelo 5 cm" criado com `slice_time_raw="4h53m"`/`prep_time_raw="7m16s"` →
   colunas geradas `slice_time_minutes=293`/`prep_time_minutes≈7.2667`, exatamente como no exemplo
   numérico de `docs/00-plano-de-arquitetura.md` §2.3. Filamentos inseridos com `price_per_kg`
   `null` (usa o padrão do perfil) e com preço próprio.
3. Excluir o perfil "Padrão" **enquanto o produto ainda apontava para ele** → `409` (FK
   `ON DELETE RESTRICT` real, não só regra de UI). Reatribuir o produto para o outro perfil → `204`.
   Excluir o perfil agora → `204`. Produto confirmado com o novo `operation_profile_id`. É
   exatamente a sequência que `deleteOperationProfile()` executa.
4. Cliente "Ateliê Nimbus" criado com contato.
5. Convite de um `operator` → aceite → papel `operator` confirmado. `operator` lendo
   `operation_profiles` → `[]` (RLS filtra, `200`, não erro) · lendo `operation_profile_options` →
   vê o nome do perfil · criando um produto → `201` (sucesso).
6. Upload de foto de produto pelo `operator` → `200`; tentativa do mesmo `operator` de subir no
   caminho `<org>/logo/` → `403 AccessDenied` (RLS da Storage da Fase 2b, confirmada também para os
   novos caminhos de produto); leitura anônima da foto pública do produto → `200`.

## 4. Perguntas em aberto para a Fase 2d

1. O motor de cálculo (`Calc` do esboço) precisa do preço padrão do perfil (`filament_price_kg`)
   para calcular o custo de um filamento sem preço próprio. Isso só pode rodar com segurança numa
   RPC/Edge Function que devolve preço calculado sem expor os campos de custo brutos a quem não é
   owner/admin — é a mesma pergunta já registrada em `docs/01-banco-de-dados.md` §10.1, agora
   relevante também para o motor, não só para o seletor de perfil.
2. `product_filaments`/`products` não têm campo de "duplicar com nome automático (cópia)" testado
   pela UI de verdade com Playwright/RTL — a validação desta fase foi via API direta; um teste de
   integração de componente (ex. Testing Library simulando o formulário completo) pode valer a
   pena quando a Fase 2d trouxer mais fluxos para testar.

## Acessórios e embalagens (`20261212000040_product_accessories.sql`)

Um produto tem um tipo, `products.kind`:

- **`print`** (padrão): peça impressa, precificada pelo motor de cálculo. Exige modelo de operação,
  tempos de fatiamento e ao menos um filamento.
- **`accessory`**: acessório ou embalagem comprado pronto (caixa, sacola, chaveiro). Tem só nome,
  foto e `sale_price` (R$ por unidade). Não tem modelo de operação (`operation_profile_id` é nulo),
  filamento, tempo nem custo.

O tipo é escolhido na criação, em `ProductFormPage.tsx`, e não muda depois. Dois checks na tabela
garantem a coerência: impresso sempre tem modelo, acessório sempre tem preço. Ao salvar,
`productColumns()` (`src/lib/api/products.ts`) zera os campos de impressão do acessório, para que
valores dos campos escondidos do formulário nunca cheguem ao banco.

O acessório não guarda custo, por decisão de produto: ele fica fora de todo cálculo de margem
(lista de produtos, resumo do orçamento e dashboard).
