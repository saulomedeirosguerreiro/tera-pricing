# Fase 1 — Banco de dados: Tera Precificador

Revisão, como subagente DBA (PostgreSQL/Supabase sênior), do ER proposto na Fase 0
(`docs/00-plano-de-arquitetura.md`), com o schema final, RLS, RPCs atômicas, testes de RLS e
seed. Tudo foi construído e testado **só localmente** (Supabase CLI + Docker); nada foi linkado
ou enviado ao projeto remoto (`xjpmdbencredhzlgnylv`) — isso é tarefa da Fase 2a.

## 1. Críticas ao ER da Fase 0 e o que mudou

1. **Tempo do produto como texto + número redundantes.** O ER da Fase 0 tinha `slice_time_raw` e
   `slice_time_minutes` como duas colunas independentes — risco real de ficarem fora de sincronia
   se alguém atualizar uma sem a outra. Resolvido com uma função SQL `parse_duration_minutes()`
   (porta exata de `Calc.parseTime()` do `docs/esboco-original.html`) e colunas `GENERATED ALWAYS AS (...) STORED`:
   o texto digitado pelo usuário (`"4h53m"`) é a única fonte de verdade, os minutos nunca podem
   divergir dele. Validado contra os dois produtos reais do esboço (ver seção 4).
2. **Geração de número de orçamento por `MAX()+1` corre risco de concorrência.** Em vez disso, uma
   tabela `organization_quote_counters` (`organization_id`, `sequence_year`, `last_number`) com
   `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` dá o próximo número atomicamente, sem lock
   manual nem race condition sob inserções concorrentes.
3. **Conflito real entre "colaborador não vê custos" e "colaborador precisa escolher um perfil ao
   cadastrar um produto".** A decisão confirmada na Fase 0 bloqueia `operator` de ler
   `operation_profiles` — mas sem acesso nenhum, a pessoa não conseguiria nem preencher o campo
   "Modelo de operação" ao criar um produto. Resolvido com uma view
   `operation_profile_options` (`id`, `organization_id`, `name` — sem nenhum campo de custo/margem),
   filtrada por "qualquer membro da empresa" em vez da policy "só owner/admin" da tabela base.
   Testado explicitamente (ver seção 5).
4. **Escalonamento de privilégio exigia mais que só RLS.** Além das policies, adicionei uma
   trigger `protect_owner_role()` em `organization_members` (BEFORE INSERT/UPDATE/DELETE) como
   defesa em profundidade: impede conceder/revogar o papel `owner` por quem não é `owner`, e
   impede remover o último `owner` da empresa — isso vale mesmo que uma policy de RLS seja mal
   configurada no futuro.
5. **"Zero como nulo" do esboço** (achado 2.5.3 da Fase 0): `products.max_per_plate` e
   `product_filaments.price_per_kg` agora são `numeric NULL`, nunca `0` como sentinela.
   `quotes.modeling_rate` tinha o mesmo problema (`m.rate > 0 ? ... : padrão`) — corrigido do
   mesmo jeito.
6. **Convite tinha RPC de aceitar, mas nenhum jeito seguro de criar.** O prompt original só
   detalhava `accept_invitation`; sem uma `create_invitation` centralizada, qualquer client
   poderia tentar inserir direto na tabela `invitations` com um hash arbitrário. Adicionei
   `create_invitation()` (owner/admin-only, gera o token, grava só o hash) como único caminho de
   escrita — a tabela não tem policy de INSERT para `authenticated`.

## 2. Extensão pedida durante a Fase 1 (fora do esboço original)

Depois do schema inicial estar desenhado, o usuário pediu explicitamente uma tabela de
**clientes vinculada ao orçamento** — isso não existe no `docs/esboco-original.html` original (lá o orçamento só
tinha `client`/`contact` como texto livre, sem cadastro).

- Nova tabela `customers` (`organization_id`, `name`, `contact` — um único campo de texto livre,
  mesma simplicidade que o esboço já tinha para o contato — , `image_path`, `created_at`/`updated_at`).
- `quotes.client_name` foi substituído por `customer_id` (FK para `customers`, `ON DELETE SET
NULL`) + `client_name_snapshot` (copiado do nome do cliente no momento da criação do orçamento,
  nunca atualizado depois — mesma lógica de imutabilidade já usada em `quote_items`). `client_contact`
  continua como texto livre no próprio orçamento, para um contato específico daquele pedido.
- RLS de `customers` segue o padrão de `products`/`quotes`: qualquer papel da empresa lê e escreve
  os clientes da própria empresa (cliente não é dado de custo/margem, então não há a restrição
  que existe em `operation_profiles`).
- Storage da foto/logo do cliente reaproveita o mesmo bucket e convenção de path dos produtos
  (`organization_id/customers/<id>.<ext>`); criação do bucket em si continua na Fase 2b.
- Migration própria (`20261206000011_customers.sql`), sem editar as migrations de `quotes` já
  escritas antes dessa decisão.

## 3. Diagrama ER final

```mermaid
erDiagram
  organizations ||--o{ organization_members : "tem"
  organizations ||--o{ operation_profiles : "define"
  organizations ||--o{ products : "cadastra"
  organizations ||--o{ customers : "cadastra"
  organizations ||--o{ quotes : "emite"
  organizations ||--o{ invitations : "convida"
  organizations ||--o{ organization_quote_counters : "numera"
  auth_users ||--o{ organization_members : "participa"
  operation_profiles ||--o{ products : "custeia"
  products ||--o{ product_filaments : "usa"
  products ||--o{ quote_items : "aparece em"
  customers ||--o{ quotes : "é o cliente de"
  quotes ||--o{ quote_items : "contém"

  organizations {
    uuid id PK
    text name
    text slug
    text logo_path
    text brand_primary_color
    text brand_accent_color
    numeric default_model_rate
    text quantity_tiers
  }
  organization_members {
    uuid id PK
    uuid organization_id FK
    uuid user_id FK
    text role "owner | admin | operator"
  }
  invitations {
    uuid id PK
    uuid organization_id FK
    text email
    text role
    text token_hash
    timestamptz expires_at
    timestamptz accepted_at
  }
  operation_profiles {
    uuid id PK
    uuid organization_id FK
    text name
    numeric filament_price_kg
    numeric guard_pct
    numeric profit_pct
    text price_mode
  }
  products {
    uuid id PK
    uuid organization_id FK
    uuid operation_profile_id FK
    text name
    numeric max_per_plate "nullable"
    text slice_time_raw
    numeric slice_time_minutes "generated"
  }
  product_filaments {
    uuid id PK
    uuid product_id FK
    numeric price_per_kg "nullable"
  }
  customers {
    uuid id PK
    uuid organization_id FK
    text name
    text contact "nullable"
    text image_path "nullable"
  }
  quotes {
    uuid id PK
    uuid organization_id FK
    uuid customer_id FK "nullable"
    text client_name_snapshot
    int sequence_year
    int sequence_number
    text status
  }
  quote_items {
    uuid id PK
    uuid quote_id FK
    uuid product_id FK "nullable"
    numeric unit_price_snapshot
    jsonb cost_breakdown_snapshot
  }
  organization_quote_counters {
    uuid organization_id FK
    int sequence_year
    int last_number
  }
```

(Diagrama resumido às colunas mais relevantes para legibilidade; o schema completo está nas
migrations.)

## 4. Decisões de `ON DELETE`

| FK                                                       | Ação       | Por quê                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `organization_members.organization_id` → `organizations` | `CASCADE`  | Sem a empresa, não há membership.                                                                                                                                                                                                                                                                                                             |
| `organization_members.user_id` → `auth.users`            | `CASCADE`  | Conta de auth excluída não deixa membership órfã. (Risco aceito: excluir a conta do único owner deixa a empresa sem owner — ação administrativa rara, fora do escopo de RLS proteger. A migration 044 liberou essa cascata: até ela, o trigger `protect_owner_role` barrava o DELETE e ninguém conseguia apagar nem o usuário nem a empresa.) |
| `invitations.organization_id` → `organizations`          | `CASCADE`  | Convite não existe sem a empresa.                                                                                                                                                                                                                                                                                                             |
| `invitations.created_by` → `auth.users`                  | `SET NULL` | O convite continua existindo para auditoria mesmo se quem o criou for removido depois.                                                                                                                                                                                                                                                        |
| `operation_profiles.organization_id` → `organizations`   | `CASCADE`  | Perfil de custo não existe sem a empresa.                                                                                                                                                                                                                                                                                                     |
| `products.organization_id` → `organizations`             | `CASCADE`  | Produto não existe sem a empresa.                                                                                                                                                                                                                                                                                                             |
| `products.operation_profile_id` → `operation_profiles`   | `RESTRICT` | Mesma regra que o esboço já impõe na UI (`btnOpDel` reatribui produtos antes de excluir um modelo) — o banco agora garante isso mesmo se alguém pular a UI.                                                                                                                                                                                   |
| `product_filaments.product_id` → `products`              | `CASCADE`  | Filamento é parte do produto, não existe sozinho.                                                                                                                                                                                                                                                                                             |
| `customers.organization_id` → `organizations`            | `CASCADE`  | Cliente não existe sem a empresa.                                                                                                                                                                                                                                                                                                             |
| `quotes.organization_id` → `organizations`               | `CASCADE`  | Orçamento não existe sem a empresa.                                                                                                                                                                                                                                                                                                           |
| `quotes.customer_id` → `customers`                       | `SET NULL` | O orçamento preserva seu histórico (via `client_name_snapshot`) mesmo se o cliente for excluído depois.                                                                                                                                                                                                                                       |
| `quotes.created_by` → `auth.users`                       | `SET NULL` | O orçamento continua no histórico da empresa mesmo se o colaborador que o criou for removido.                                                                                                                                                                                                                                                 |
| `quote_items.quote_id` → `quotes`                        | `CASCADE`  | Item não existe sem o orçamento.                                                                                                                                                                                                                                                                                                              |
| `quote_items.product_id` → `products`                    | `SET NULL` | O item do orçamento preserva seu histórico (`product_name_snapshot` + `cost_breakdown_snapshot`) mesmo se o produto for excluído depois — é exatamente a "imutabilidade do histórico" pedida no prompt original.                                                                                                                              |

## 5. RLS por tabela (resumo — ver `20261206000013_rls_policies.sql` para o SQL completo)

| Tabela                             | Quem lê                                             | Quem escreve                                                                                                |
| ---------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `organizations`                    | qualquer membro                                     | `UPDATE`: owner/admin · `DELETE`: owner · `INSERT`: só via RPC                                              |
| `organization_members`             | qualquer membro                                     | `UPDATE`/`DELETE`: owner/admin (+ trigger `protect_owner_role` impede escalonamento) · `INSERT`: só via RPC |
| `invitations`                      | owner/admin                                         | `DELETE`: owner/admin · `INSERT`/aceitação: só via RPC                                                      |
| `operation_profiles`               | **só owner/admin**                                  | owner/admin                                                                                                 |
| `operation_profile_options` (view) | qualquer membro (só `id`/`name`)                    | — (view só de leitura)                                                                                      |
| `products`, `product_filaments`    | qualquer membro                                     | qualquer membro                                                                                             |
| `customers`                        | qualquer membro                                     | qualquer membro                                                                                             |
| `quotes`, `quote_items`            | qualquer membro                                     | qualquer membro                                                                                             |
| `organization_quote_counters`      | ninguém via API — só a função `next_quote_number()` | —                                                                                                           |

`anon` nunca aparece em nenhuma policy — como `is_org_member()` exige `auth.uid()`, qualquer
sessão anônima recebe zero linhas em qualquer tabela, confirmado nos testes.

## 6. RPCs

- `is_org_member(org_id, roles[])` — `STABLE SECURITY DEFINER`, `search_path` fixo, consulta
  `organization_members` direto. Usada por toda policy do schema.
- `create_organization_with_owner(name, slug)` — cria a empresa, o membership de owner
  (`auth.uid()`) e um perfil de operação "Padrão" (nos valores-padrão de `DEFAULT_SETTINGS`), tudo
  numa transação.
- `create_invitation(org_id, email, role, ttl_hours=72)` — só owner/admin; gera o token, grava só
  o hash sha256, devolve o token em texto puro uma única vez.
- `accept_invitation(token)` — valida hash + expiração + uso único; concede **exatamente** o papel
  do convite; marca como aceito.

## 7. Testes de RLS

26 asserções pgTAP, autocontidas (criam suas próprias fixtures, fazem `rollback` no final — não
tocam nos dados do `seed.sql`), cobrindo:

- Isolamento entre duas empresas (produtos, clientes, orçamentos) — leitura e escrita.
- `operator` não lê `operation_profiles` mas lê `operation_profile_options`; `admin` lê
  `operation_profiles`.
- `operator` não pode inserir em `operation_profiles` (viola RLS) nem se autopromover.
- `admin` não pode promover ninguém a `owner`; o único `owner` não pode se autodegradar.
- `operator` não pode criar convites; `owner` pode.
- `accept_invitation` rejeita token inválido, token expirado e reuso de token já aceito; concede
  exatamente o papel do convite.
- `anon` não lê nada em nenhuma das 5 tabelas testadas.

**Resultado:** `Files=1, Tests=26 ... Result: PASS`.

Como rodar:

```bash
supabase start          # stack local (idempotente se já estiver rodando)
supabase test db --local
```

Como resetar o banco local (reaplica todas as migrations + seed do zero):

```bash
supabase db reset
```

Como parar o stack local sem perder nada (migrations/seed/tipos ficam no disco e no git):

```bash
supabase stop
```

## 8. Tipos TypeScript

Gerados com `supabase gen types typescript --local` (808 linhas, inclui todas as tabelas + a view
`operation_profile_options`). **Atualizado na Fase 2a**: o arquivo foi movido de
`supabase/database.types.ts` (local temporário, enquanto não existia `src/`) para
`src/types/database.ts`, que é o local definitivo consumido por `src/lib/supabase/client.ts`. O
repositório já está linkado ao projeto remoto (`supabase link --project-ref xjpmdbencredhzlgnylv`,
feito na Fase 2a — só registra a referência do projeto localmente, não escreveu nada no banco
remoto). Para regerar os tipos a partir do schema local: `supabase gen types typescript --local >
src/types/database.ts`.

## 9. Fixture dourada para a Fase 2d

O orçamento de exemplo em `supabase/seed.sql` ("Modelo 5 cm" × 50 un) tem seus valores de
`unit_price_snapshot`/`total_snapshot`/`cost_breakdown_snapshot` calculados à mão a partir da
mesma fórmula documentada em `docs/00-plano-de-arquitetura.md` §2.3 (não inventados):
`unitCost ≈ R$ 12,615435`, preço arredondado `R$ 34,10`, total `R$ 1.705,00`. Isso pode ser
reaproveitado como teste de regressão quando o motor de cálculo for portado para TypeScript.

## 10. Perguntas em aberto para a Fase 2

1. **Como um `operator` vê o preço sugerido sem ler `operation_profiles`?** A tela de produto do
   esboço mostra preço/tabela B2B calculados a partir do perfil de custo. Com o perfil bloqueado
   para `operator`, o cálculo do preço precisa rodar em algum lugar que o `operator` não acessa
   diretamente — uma Edge Function ou RPC `SECURITY DEFINER` que devolve só o preço (não os
   campos de custo) é o caminho mais natural. Isso é trabalho da Fase 2d (motor de cálculo), mas
   a Fase 2 precisa decidir isso antes de montar a tela do produto para um `operator`.
2. **Convite por link manual (MVP) vs. e-mail automático.** Confirmado na Fase 0 que o MVP não
   depende de um provedor de e-mail transacional — o owner/admin copia o link gerado por
   `create_invitation()`. Isso implica a UI da Fase 2b vai precisar de uma tela "copiar link de
   convite" em vez de um simples "enviar e-mail".
3. **`quotes.status`** ficou com os valores `draft/sent/accepted/rejected/expired`, mas o prompt
   original só mencionou "com status" sem detalhar o fluxo. Confirmar se faz sentido alguma
   automação (ex.: marcar como `expired` quando `validity_days` passar) ou se isso é só manual na
   Fase 2.
4. **Deletar orçamento/produto sem restrição de papel** — mantive paridade com o esboço (qualquer
   colaborador pode excluir), mas agora que há histórico real, pode valer a pena restringir
   exclusão de orçamentos `sent`/`accepted` a owner/admin na Fase 2 (hoje o RLS permite qualquer
   papel; é uma regra de produto, não de segurança, então ficou de fora do escopo da Fase 1).

## 11. Adições da Fase 2b (storage + leitura de membros)

Duas migrations novas, escritas durante a Fase 2b, sem editar nenhuma migration já aplicada —
detalhes completos em `docs/02-auth-e-equipe.md`:

- `20261206000014_storage_org_assets.sql`: bucket `org-assets` (público para leitura) com
  policies de escrita por `organization_id`, e o path `<org_id>/logo/*` restrito a `owner`/`admin`.
- `20261206000015_list_organization_members.sql`: RPC `list_organization_members(org_id)` —
  necessária porque `auth.users` (onde o e-mail do membro vive) não é exposta via PostgREST;
  `SECURITY DEFINER` com checagem explícita de `is_org_member()` no corpo da função.
