# Fase 0 — Plano de arquitetura: Tera Precificador (SaaS multiempresa)

## Contexto

Hoje o "Tera Precificador" existe como um único `docs/esboco-original.html` (1050 linhas, sem build, sem backend) que calcula o custo e o preço de venda de peças impressas em 3D e gera um PDF de orçamento/pedido via `window.print()`. Todo o estado vive em `localStorage` do navegador, para um único usuário, de uma única empresa, sem autenticação.

O objetivo é transformar isso num SaaS real: React + TypeScript + Vite + Tailwind + Supabase, multiempresa (cada empresa com dados isolados, logo própria, colaboradores com papéis), preservando fielmente a lógica de cálculo do esboço. Este documento é a entrega da **Fase 0**: análise do esboço, decisões de arquitetura, diagrama ER, matriz de papéis, estrutura de pastas e plano de fases — **sem código de aplicação**.

As 4 decisões de produto que mudam a estrutura do banco já foram confirmadas com o usuário e estão refletidas abaixo (seção "Decisões confirmadas").

## 1. Decisões confirmadas pelo usuário

1. **Histórico de orçamentos**: o app vai manter uma lista real de orçamentos/pedidos por empresa (com status), não um "documento único" como hoje.
2. **Congelamento do cálculo**: por ora, **não** vamos implementar uma trava de "congelar ao enviar" na UI — o app continua recalculando com os custos vigentes, como hoje. Ainda assim, cada orçamento salvo grava (insert, não update) o preço e a composição de custo daquele momento, então orçamentos antigos **naturalmente não são reescritos** quando um custo muda depois — isso satisfaz o requisito de "histórico imutável" do prompt original sem exigir uma feature de "travar" na experiência do usuário. Se no futuro quiser bloquear edição de orçamentos "enviados", é uma extensão natural do schema já proposto.
3. **Visibilidade de custos/margem**: só papéis Owner/Admin veem "Custos da operação" (margem, lucro, impostos, modelos de operação). Colaboradores operacionais cadastram produtos e montam orçamentos vendo o preço sugerido, não a composição interna de custo.
4. **Dados sensíveis no repo**: os PDFs reais de orçamento, `Logomarca Tera.html` (894KB) e as fotos de amostra foram **removidos do repositório e do histórico do Git** (via `git filter-repo` + force-push) antes de abrirmos a Fase 2.

## 2. Análise do esboço (`docs/esboco-original.html`)

### 2.1 Telas e fluxo de usuário

| Tela                                                     | Conteúdo                                                                                                                                                                                                                                                                                                                                                                |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Produto** (padrão)                                     | Nome + foto do produto · seletor de "modelo de operação" · tabela de filamentos por cor (peça/suporte/purga/torre/preço) · tempo total e de preparação, trocas de filamento, unidades no fatiamento · máximo por mesa, pós-processamento, embalagem                                                                                                                     |
| **Custos da operação** (`⚙`)                             | Abas de "modelos de operação" (perfis de custo) · material e energia · máquina · mão de obra e perdas · modo de lucro (cascata ou margem única) · preço de venda (impostos/taxas/comissão/arredondamento/markup revenda) · campos globais da empresa: hora de modelagem padrão, faixas de quantidade da tabela B2B, dados da empresa (nome/CNPJ/telefone/e-mail/cidade) |
| **Orçamento / Pedido**                                   | Tipo de documento (orçamento × pedido) · dados do cliente · itens (produto, quantidade, total editável) · serviço de modelagem 3D opcional · condições (validade, pagamento, entrega) · observações · documento A4 pronto para imprimir/PDF                                                                                                                             |
| **Painel de resultados** (lateral, muda conforme a tela) | Card "preço sugerido" com seletor de quantidade, tabela B2B por faixa de quantidade, breakdown "como o preço é montado" (modo cascata), gráfico de barras + legenda de para onde vai o preço, medidor de desperdício de filamento                                                                                                                                       |

Ações auxiliares: criar/duplicar/excluir produto; criar/duplicar/excluir modelo de operação; adicionar/remover filamento; adicionar/remover item do orçamento; iniciar novo orçamento (hoje: zera o documento corrente); copiar tabela B2B para a área de transferência; exportar/importar backup JSON; upload de foto do produto (drag-and-drop ou clique, redimensionada para 480px e salva como JPEG).

### 2.2 Entidades identificadas

- **Settings (global da config atual)** — hoje é um objeto único; parte dele é "por modelo de operação" (`PROFILE_KEYS`) e parte é "vale para toda a empresa": hora de modelagem padrão (`modelRate`), faixas de quantidade (`tiers`), dados da empresa (`coName`, `coDoc`, `coPhone`, `coEmail`, `coCity`).
- **OperationProfile** ("modelo de operação") — um perfil de custo completo, reutilizável por vários produtos: preço de filamento padrão, energia, consumo da impressora, preço/vida útil/manutenção da impressora, tempo de troca de cor, nº de impressoras e horas/dia, valor da hora, tempos de preparo de mesa/pedido, taxa de falha, modo de lucro (cascata × margem), garantia%, lucro%, impostos saem do lucro ou somam ao preço, impostos/taxas/comissão, arredondamento, markup de revenda.
- **Product** — nome, foto, `unitsInSlice`, `maxPerPlate`, `time` (duração do fatiamento), `prep` (duração do preparo), `changes` (nº trocas de cor), `postMin`, `pack` (R$ embalagem/un), referência a um `OperationProfile`, lista de `Filament`.
- **Filament** (por produto) — cor, gramas de peça, gramas de suporte, gramas de purga, gramas de torre, preço R$/kg próprio (opcional — vazio usa o preço padrão do perfil).
- **Quote/Order** ("orçamento/pedido") — hoje é um objeto único no estado; vai virar uma tabela com histórico: número sequencial, tipo (orçamento/pedido), cliente/contato, validade, condições de pagamento/entrega, observações, "mostrar imagens no PDF", serviço de modelagem 3D (ligado/desligado, por hora ou valor fechado, horas/valor/prazo/descrição), lista de `QuoteItem`.
- **QuoteItem** — produto, quantidade, total (sugerido pela tabela B2B ou editado manualmente pelo usuário — nesse caso o app para de recalcular aquele item quando produto/quantidade não mudam).

### 2.3 Motor de cálculo (`Calc`), com exemplo numérico

Fórmulas em `docs/esboco-original.html:217-329`, puras (sem DOM) — ótimo ponto de partida para portar como funções TypeScript testáveis (Fase 2d).

**`parseTime(str)`** — converte "4h53m", "7m16s", "6m16s + 15m37s" ou um número puro (interpretado como minutos) em minutos totais, somando `d*1440 + h*60 + m + s/60` por cada trecho casado pela regex `/(\d+(?:\.\d+)?)\s*(d|h|m|s)/g`.

**`base(produto, perfil)`** — constantes do produto independentes da quantidade do pedido:

- `k` = unidades por fatiamento (mín. 1)
- para cada filamento: preço R$/g = (preço próprio > 0 ? preço próprio : preço padrão do perfil) / 1000; gramas de peça por unidade = (modelo+suporte)/k; gramas de desperdício (purga+torre) **não dividem por k** — são fixas por mesa, não por peça
- `unitMin` = (tempo total − preparo − tempo de trocas) / k; se isso for ≤ 0, **ignora o tempo de trocas no cálculo** e emite aviso (ex.: trocas de cor consomem mais tempo do que o fatiamento todo — situação real no `Modelo 5 cm` de exemplo: 134 trocas × 55s = 122,83 min de trocas, dentro de 293 min totais e 7,27 min de preparo, então ainda sobra tempo: unitMin = (293 − 7,27 − 122,83)/1 ≈ **162,9 min/unidade**).

**`plate(base, n, perfil)`** — uma mesa com `n` unidades. Preparo, trocas de cor, purga e torre **não aumentam com `n`** (ficam numa mesa só); só o tempo de impressão por unidade escala.

- minutos = preparo + trocas + n×unitMin; horas = minutos/60
- material = n × custo-peça; desperdício = custo-purga+torre (fixo); energia = horas × (W/1000) × R$/kWh; máquina = horas × (preço impressora/vida útil + manutenção/h); mão de obra da mesa = tempo de preparo de mesa × valor-hora

**`quote(produto, perfil, Q)`** — custo e preço final para um pedido de `Q` unidades:

1. `per` = unidades por mesa (limitado por `maxPerPlate`, por `Q` e por `k`); monta `Q÷per` mesas cheias + 1 mesa com o resto
2. soma material, desperdício, energia, máquina e mão-de-obra-de-mesa de todas as mesas
3. reserva de falhas = custo-de-produção × `f/(1−f)`, com `f` = taxa de falha % (máx. 90%) — infla o custo para cobrir reimpressões
4. mão de obra total = mão-de-obra-de-mesa + `Q`×pós-processamento×valor-hora + atendimento-do-pedido×valor-hora
5. custo unitário = (material+desperdício+energia+máquina+mão-de-obra+embalagem+falhas) / Q
6. **Modo cascata** (padrão): custo + garantia% = custo-com-garantia; + lucro% sobre isso = preço bruto; se "impostos somam ao preço", divide por `(1 − impostos%)`; senão os impostos saem do lucro líquido
7. **Modo margem única**: preço = custo / (1 − impostos% − margem%)
8. preço final é arredondado para cima no passo configurado (ex.: múltiplos de R$0,10)
9. também calcula: preço mínimo (break-even), prazo de produção (horas ÷ nº de impressoras ÷ horas/dia), % de desperdício de filamento, preço de revenda sugerido (preço × markup), e o breakdown por unidade usado no gráfico de barras

Exemplo concreto com os dados reais do `Modelo 5 cm` (`docs/esboco-original.html:362-365`, perfil padrão `docs/esboco-original.html:332-345`): 4 filamentos, preço padrão R$120/kg, `k=1`, `changes=134`, `swapSec=55` → tempo de trocas ≈122,83 min; tempo total 293 min; preparo 7,27 min → `unitMin≈162,9 min`. Isso bate com o aviso de "trocas" só aparecer quando o tempo não sobra — útil como caso de teste de regressão (Fase 2d).

### 2.4 Valores fixos que devem virar configuração (e já são, no esboço)

A maior parte dos "números de exemplo" (preço do filamento R$120/kg, impressora R$8.000, 6000h de vida útil, R$0,95/kWh etc.) já está em `DEFAULT_SETTINGS` — ou seja, já são configuráveis, só precisam continuar como _seed_ de um novo `OperationProfile`, não como valores embutidos no código novo.

Pontos que **não** são configuráveis hoje e deveriam ser avaliados:

- `SHOW_LEAD_TIME = false` (`docs/esboco-original.html:757`) — um feature flag embutido no código que esconde o campo e a linha de "prazo de entrega" no PDF, embora todo o código da feature exista. Proposta: tratar como _assumption_ — manter oculto por padrão no v1 (replicando o comportamento atual), sem virar configuração de empresa agora; reavaliar se algum cliente pedir.
- Textos padrão do orçamento (`payment`, `delivery`, `notes` em `DEFAULT_QUOTE`, `docs/esboco-original.html:352-359`) estão em português fixo no código. Proposta: continuam como _valor inicial sugerido_ ao criar uma empresa nova (seed), mas editáveis por empresa — já é essencialmente o comportamento atual, só muda de "constante JS" para "default no banco".
- Paleta de cores da marca (`--ink`, `--mint` etc., `docs/esboco-original.html:12-15`) e o SVG do logo da Tera estão fixos no CSS/HTML. Isso **precisa** virar por-empresa (upload de logo + cor de destaque), conforme a visão de negócio do prompt original.

### 2.5 Inconsistências, bugs e lacunas encontrados

1. **Orçamento não tem histórico** — `state.quote` é um único objeto; "Novo documento" (`docs/esboco-original.html:963-966`) só limpa campos e incrementa `seq`. Resolvido pela decisão confirmada nº1 (vai virar tabela com histórico).
2. **Preço de um item de orçamento é recalculado ao vivo** com os custos _atuais_ do produto (`quoteData()`, `docs/esboco-original.html:735-754`), a menos que o usuário tenha digitado um total manual. Resolvido pela decisão confirmada nº2 (snapshot por insert, sem travar a UI por agora).
3. **`maxPerPlate = 0` é tratado como "não definido"** (`Math.round(p.maxPerPlate || b.k)`, `docs/esboco-original.html:270`) — mesmo padrão aparece em `f.price > 0 ? ... : padrão` e `m.rate > 0 ? ... : padrão`. É um "zero como nulo" disfarçado. No banco novo, esses campos devem ser `nullable`, com `NULL` significando "usar o padrão", nunca `0`.
4. **`failMigrated`** (`docs/esboco-original.html:337`) é uma flag de migração de uma versão antiga do app (quando a taxa de falha deixou de ser uma reserva separada e passou a ser cobrta pela garantia) — é estado de migração do cliente antigo, não uma regra de negócio; não precisa existir no schema novo.
5. **`profitGross`** é calculado (`docs/esboco-original.html:306`) mas não aparece em nenhum lugar da UI atual — campo possivelmente morto; não portar, a menos que haja uso futuro planejado.
6. **Backup exportado (`tera-precificador-2026-11-29.json`) estava num formato mais antigo** (sem `profiles`/`priceMode`/`quote`) do que o `docs/esboco-original.html` atual — era só um arquivo de exemplo/backup do usuário, não uma segunda fonte de verdade; o `docs/esboco-original.html` prevalece (o arquivo foi removido do repositório, decisão confirmada nº4).
7. **Arquivos de dados reais de clientes no repositório** (PDFs de orçamento com nomes de empresas reais, `Logomarca Tera.html` de 894KB, fotos de amostra) — resolvido pela decisão confirmada nº4 (removidos do repo e do histórico do Git).

## 3. Decisões de arquitetura (auth, authz, multi-tenant, Storage)

- **Autenticação**: Supabase Auth (e-mail+senha) para login/cadastro/recuperação de senha; sessão gerenciada via `supabase-js` num contexto React; rotas protegidas por loader do React Router que verifica sessão antes de renderizar.
- **Seleção de empresa ativa**: se o usuário não pertence a nenhuma empresa → onboarding (criar empresa); se pertence a 1 → seleciona automaticamente; se pertence a várias → seletor de empresa, guardando a última escolhida só como conveniência de UI (toda query sensível é protegida por RLS de qualquer forma, então a UI nunca é a fonte de verdade da permissão).
- **Autorização real = RLS no Postgres.** Guards no front (esconder a aba "Custos da operação" de quem não é Owner/Admin, por exemplo) são só UX. **Nunca** baseada em `user_metadata`.
- **Função auxiliar de permissão**: `is_org_member(org_id uuid, min_role text[] default null) returns boolean`, `SECURITY DEFINER`, `search_path` fixo (`pg_catalog, public`), consultando diretamente `organization_members` (sem recursão de policies — a função não aciona outra tabela com RLS que dependa dela).
- **Convites**: tabela própria de convites da aplicação (não é o convite nativo do Supabase Auth). Token gerado, guardado como hash (nunca em texto puro), com expiração e uso único; ao aceitar, cria a linha em `organization_members` com **exatamente o papel do convite** (nunca um papel maior escolhido pelo convidado) — sem caminho de escalonamento de privilégio. Para o MVP, o convite gera um link para o Owner/Admin copiar e enviar manualmente (sem depender de um provedor de e-mail transacional agora); enviar e-mail automático fica como melhoria futura, não bloqueante.
- **Storage**: um bucket (`org-assets`) com path prefixado por `organization_id/...` para logo da empresa e fotos de produto. Como o PDF de orçamento é visto/impresso pelo cliente final (fora da aplicação), a leitura de logo/fotos precisa ser pública ou via URL assinada de longa duração; escrita (upload/exclusão) restrita a membros da empresa (Owner/Admin para logo; qualquer colaborador para foto de produto, já que hoje qualquer usuário pode trocar foto de produto). Só o path fica salvo nas tabelas.
- **Segredos**: o front usa só a `anon key` (vai para `.env`, que não é versionado — só `.env.example`). A `service_role` key nunca aparece no front nem no repositório; usada apenas dentro de Edge Functions, se e quando necessário.
- **Ambiente Supabase**: Supabase CLI já está instalado e autenticado localmente (`supabase 2.117.0`), e o projeto já existe no Supabase (`Tera Pricing`, ref `xjpmdbencredhzlgnylv`, região `us-east-1`, Postgres 17) — ainda não linkado a este repositório (`supabase link` será feito na Fase 2a). Docker também está disponível, então o ambiente local do Supabase (banco local + migrations) funciona normalmente. Não há MCP do Supabase configurado neste ambiente; o trabalho de banco será feito via Supabase CLI.

## 4. Diagrama ER proposto (sujeito a revisão do subagente DBA na Fase 1)

```mermaid
erDiagram
  organizations ||--o{ organization_members : "tem"
  organizations ||--o{ operation_profiles : "define"
  organizations ||--o{ products : "cadastra"
  organizations ||--o{ quotes : "emite"
  organizations ||--o{ invitations : "convida"
  auth_users ||--o{ organization_members : "participa"
  operation_profiles ||--o{ products : "custeia"
  products ||--o{ product_filaments : "usa"
  products ||--o{ quote_items : "aparece em"
  quotes ||--o{ quote_items : "contém"

  organizations {
    uuid id PK
    text name
    text slug
    text logo_path
    text brand_primary_color
    text brand_accent_color
    text doc_cnpj
    text doc_phone
    text doc_email
    text doc_city
    numeric default_model_rate
    text quantity_tiers
    text default_payment_terms
    text default_delivery_terms
    text default_notes
    timestamptz created_at
  }
  organization_members {
    uuid id PK
    uuid organization_id FK
    uuid user_id FK
    text role
    timestamptz created_at
  }
  invitations {
    uuid id PK
    uuid organization_id FK
    text email
    text role
    text token_hash
    timestamptz expires_at
    timestamptz accepted_at
    uuid created_by FK
  }
  operation_profiles {
    uuid id PK
    uuid organization_id FK
    text name
    numeric filament_price_kg
    numeric kwh_price
    numeric printer_watts
    numeric printer_price
    numeric printer_life_hours
    numeric maintenance_hour
    numeric swap_seconds
    int machines
    numeric hours_per_day
    numeric labor_rate_hour
    numeric plate_setup_min
    numeric order_setup_min
    numeric fail_rate_pct
    text price_mode
    numeric guard_pct
    numeric profit_pct
    text tax_on_top
    numeric margin_pct
    numeric tax_pct
    numeric fees_pct
    numeric commission_pct
    numeric round_step
    numeric reseller_markup
    timestamptz created_at
    timestamptz updated_at
  }
  products {
    uuid id PK
    uuid organization_id FK
    uuid operation_profile_id FK
    text name
    numeric units_in_slice
    numeric max_per_plate "nullable"
    text slice_time_raw
    numeric slice_time_minutes
    text prep_time_raw
    numeric prep_time_minutes
    int color_changes
    numeric post_processing_min
    numeric packaging_cost
    text image_path "nullable"
    timestamptz created_at
    timestamptz updated_at
  }
  product_filaments {
    uuid id PK
    uuid product_id FK
    int position
    text color_hex
    numeric model_grams
    numeric support_grams
    numeric purge_grams
    numeric tower_grams
    numeric price_per_kg "nullable"
  }
  quotes {
    uuid id PK
    uuid organization_id FK
    int sequence_number
    int sequence_year
    text doc_type
    text status
    text client_name
    text client_contact
    int validity_days
    text payment_terms
    text delivery_terms
    text notes
    boolean show_images
    boolean modeling_on
    text modeling_mode
    numeric modeling_hours
    numeric modeling_rate
    numeric modeling_fixed
    numeric modeling_days
    text modeling_desc
    uuid created_by FK
    timestamptz created_at
    timestamptz updated_at
  }
  quote_items {
    uuid id PK
    uuid quote_id FK
    uuid product_id FK "nullable"
    text product_name_snapshot
    numeric quantity
    numeric unit_price_snapshot
    numeric total_snapshot
    boolean is_custom_total
    numeric suggested_total_snapshot
    jsonb cost_breakdown_snapshot
  }
```

Notas:

- `organizations` concentra os campos "globais" hoje espalhados em `DEFAULT_SETTINGS` fora de `PROFILE_KEYS` (dados da empresa, hora de modelagem padrão, faixas de quantidade, textos padrão do orçamento).
- `operation_profiles` é a tabela dos "modelos de operação" — já é multi-perfil no esboço atual, só muda de array no `localStorage` para tabela.
- `quote_items` guarda `cost_breakdown_snapshot` (jsonb com o resultado completo de `Calc.quote()` daquele momento) — resolve a "imutabilidade do histórico" por _insert-only_, sem precisar de uma feature de "congelar" na UI (decisão confirmada nº2).
- `max_per_plate` e `price_per_kg` ficam `nullable`, corrigindo o "zero como nulo" do esboço (achado 2.5.3).
- O subagente DBA da Fase 1 pode propor normalizações adicionais (ex.: separar textos padrão de orçamento numa tabela própria), índices, checks e o `ON DELETE` de cada FK.

## 5. Matriz de papéis × permissões (proposta)

| Ação                                                     | Owner | Admin                          | Operador (colaborador) |
| -------------------------------------------------------- | ----- | ------------------------------ | ---------------------- |
| Ver/editar "Custos da operação" (modelos, margem, lucro) | ✅    | ✅                             | ❌                     |
| Criar/editar produtos e filamentos                       | ✅    | ✅                             | ✅                     |
| Ver preço sugerido e tabela B2B                          | ✅    | ✅                             | ✅                     |
| Criar/editar orçamentos e pedidos                        | ✅    | ✅                             | ✅                     |
| Editar branding (logo, cor) e dados da empresa           | ✅    | ✅                             | ❌                     |
| Convidar/remover colaboradores                           | ✅    | ✅                             | ❌                     |
| Mudar papel de um colaborador                            | ✅    | ❌ (não pode promover a Owner) | ❌                     |
| Excluir a empresa                                        | ✅    | ❌                             | ❌                     |

(Nomes de papel e limites exatos de Admin podem ser refinados na Fase 1; a linha "custos" segue a decisão confirmada nº3.)

## 6. Estrutura de pastas proposta

```
tera-pricing/
├── src/
│   ├── app/                     # páginas por rota
│   │   ├── auth/                 # login, cadastro, recuperar senha
│   │   ├── onboarding/           # criar empresa
│   │   ├── products/
│   │   ├── quotes/
│   │   ├── settings/             # operação, equipe, branding, empresa
│   │   └── dashboard/
│   ├── components/
│   │   ├── ui/                   # design system (botão, input, tabela, tabs…)
│   │   ├── products/
│   │   ├── quotes/
│   │   └── settings/
│   ├── lib/
│   │   ├── calc/                  # motor de cálculo puro, portado do docs/esboco-original.html, com testes
│   │   ├── supabase/               # client, tipos gerados, queries
│   │   └── auth/
│   ├── hooks/
│   ├── types/
│   └── routes.tsx
├── supabase/
│   ├── migrations/
│   ├── seed.sql
│   └── config.toml
├── docs/
│   ├── 00-plano-de-arquitetura.md
│   └── 01-banco-de-dados.md       # Fase 1
├── .env.example
└── package.json
```

## 7. Stack complementar (justificativa)

- **Estado de servidor**: TanStack Query + `supabase-js` — padrão idiomático com Supabase, cuida de cache/invalidação sem reinventar.
- **Formulários/validação**: React Hook Form + Zod — schemas Zod compartilháveis entre validação de formulário e (se necessário) validação de entrada em Edge Functions.
- **UI**: Radix UI (primitivas acessíveis de tabs/select/dialog, que o esboço já usa via `role="tablist"`/`role="radiogroup"`) estilizado com Tailwind, reaproveitando a paleta de cores já definida no CSS do esboço como tokens do tema.
- **Testes**: Vitest para o motor de cálculo (funções puras, sem DOM) e para componentes com React Testing Library; Playwright fica como possível adição futura para e2e, não obrigatório na Fase 2.
- **PDF**: manter a abordagem de `window.print()` para impressão/PDF do orçamento (como no esboço) — já funciona bem e evita dependência nova; gerar PDF sem diálogo de impressão (ex.: `react-pdf`) fica como melhoria futura.

## 8. Plano de fases e riscos

| Fase     | Entrega                                                                                                                      | Principal risco                                                                                                                       |
| -------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 0 (esta) | Plano de arquitetura                                                                                                         | Interpretar errado uma fórmula do esboço — mitigado por rastreio linha a linha acima                                                  |
| 1        | Schema + RLS + testes de RLS + tipos gerados (subagente DBA)                                                                 | Recursão de policy / performance multi-tenant — mitigado com função `SECURITY DEFINER` e índices em `organization_id`                 |
| 2a       | Scaffold (Vite, TS, Tailwind, Router, ESLint, Prettier, commitlint, Husky, CI, `.env.example`)                               | —                                                                                                                                     |
| 2b       | Auth, onboarding, branding, equipe e convites                                                                                | Convite sem e-mail automático no MVP (link manual) — aceito como simplificação, não bloqueante                                        |
| 2c       | Cadastros (produtos, filamentos, modelos de operação)                                                                        | Fidelidade aos campos e nomes do esboço                                                                                               |
| 2d       | Motor de cálculo + simulador, portado como funções puras com testes que reproduzem os números do `docs/esboco-original.html` | Qualquer divergência numérica quebra a confiança no preço — mitigado com testes-dourados usando os dois produtos de exemplo do esboço |
| 2e       | Dashboard e polimento (acessibilidade, responsivo, estados vazio/erro/loading, pt-BR)                                        | —                                                                                                                                     |

## 9. Checklist de segurança (do prompt original, mantido)

- [ ] RLS ativo em todas as tabelas
- [ ] Sem `service_role` no front ou no repositório
- [ ] Autorização nunca baseada em `user_metadata`
- [ ] Validação no cliente e no banco
- [ ] Convites com token em hash, expiração e uso único
- [ ] Sem escalonamento de privilégio entre papéis
- [ ] Apenas `.env.example` versionado
- [ ] Advisors de segurança e performance do Supabase executados e corrigidos

## 10. Status das pendências de limpeza do repositório

Os arquivos de dados reais de clientes (PDFs de orçamento, `Logomarca Tera.html`, fotos de amostra, backup JSON antigo) já foram removidos do repositório e do histórico do Git via `git filter-repo`, com force-push ao GitHub. Uma cópia local desses arquivos foi preservada fora do repositório, fora do controle de versão.
