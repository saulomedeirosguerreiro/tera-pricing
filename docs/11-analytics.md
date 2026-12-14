# Google Analytics

O app usa o **Google Analytics 4** pela lib [`react-ga4`](https://www.npmjs.com/package/react-ga4).

## Onde fica o ID

- O ID de métricas (`G-...`) vem da variável `VITE_GA_MEASUREMENT_ID`.
- Na Vercel ela existe **só no ambiente Production**. Por isso localhost e previews não carregam o GA e não sujam as métricas.
- Sem a variável, `initAnalytics()` (`src/lib/analytics/ga.ts`) não faz nada.
- Para testar localmente, rode com a variável no `.env.local` (lembre de tirar depois).

## Páginas vistas

- O GA4 registra a primeira página sozinho.
- As trocas de rota da SPA são contadas pela **medição otimizada** do stream da web: _Admin > Fluxos de dados > Medição otimizada > Visualizações de página > "Mudanças de página com base em eventos do histórico do navegador"_.
- Essa opção precisa ficar ligada (é o padrão). O código não envia `page_view` manual para não contar em dobro.

## Dados enviados

Nenhum dado pessoal: sem e-mail, nome ou ID de empresa. A Política de Privacidade (`/privacidade`, seções 4 e 8) informa o uso.

## Conferir

Abra o site em produção e veja a visita em **GA > Relatórios > Tempo real**.

## Eventos do produto

Todos passam por `track()` em `src/lib/analytics/ga.ts`. O catálogo tipado `AnalyticsEvents` é a fonte da verdade: um evento fora dele, ou com parâmetro errado, não compila.

**Regras de privacidade** (o teste `ga.test.ts` confere as duas primeiras):

- Sem identificadores (usuário, empresa, cliente), nomes, e-mails ou texto digitado. Na busca vai só `results_count`.
- `value` em R$ só na assinatura do Tera (`begin_checkout`, `purchase`). Orçamentos e vendas dos clientes vão com contagens e tipos.
- O evento sai **depois** que a ação deu certo, nunca no clique. Assim os números batem com o banco.

| Grupo      | Evento                                                   | Parâmetros                                                           |
| ---------- | -------------------------------------------------------- | -------------------------------------------------------------------- |
| Conta      | `sign_up`                                                | `method`, `via_invite`                                               |
|            | `login`                                                  | `method`                                                             |
|            | `org_created`                                            | —                                                                    |
|            | `invite_sent` / `invite_accepted`                        | `role` / —                                                           |
| Assinatura | `begin_checkout`                                         | `plan`, `value`, `currency`                                          |
|            | `purchase`                                               | `plan`, `value` (0 no teste grátis), `currency`, `trial`             |
|            | `paywall_shown`                                          | `reason` (status da assinatura)                                      |
| Tour       | `tutorial_begin` / `tutorial_complete` / `tutorial_skip` | `step` no skip (0 = pulou na boas-vindas)                            |
| Produtos   | `product_created`                                        | `kind`, `from` (`products` ou `quote`)                               |
| Orçamentos | `quote_created`                                          | `mode` (`full`/`quick`), `doc_type`                                  |
|            | `quote_item_added`                                       | `source` (`product`/`quick`)                                         |
|            | `quote_status_changed`                                   | `from`, `to`                                                         |
|            | `quote_converted_to_order`                               | `items_count`                                                        |
|            | `quote_pdf_downloaded`                                   | `from` (`editor`/`preview`)                                          |
|            | `share`                                                  | `method: whatsapp`, `content_type: quote`                            |
| Vendas     | `sale_created`                                           | —                                                                    |
|            | `commission_paid`                                        | `count`                                                              |
| Financeiro | `finance_entry_created`                                  | `direction` (`in`/`out`), `kind` (`bill`/`transaction`/`recurrence`) |
|            | `finance_entry_settled`                                  | `direction`                                                          |
| Cadastros  | `customer_created` / `seller_created`                    | —                                                                    |
| Ajustes    | `branding_updated`                                       | `has_logo`                                                           |
|            | `data_exported`                                          | `dataset`                                                            |
| Navegação  | `search`                                                 | `results_count`                                                      |
|            | `support_clicked`                                        | `from` (`app`/`login`)                                               |

**Propriedades de usuário** (`useAnalyticsIdentity`, no `AppLayout`): `user_role` e `plan_status` da empresa ativa.

### Adicionar um evento

1. Acrescente a entrada em `AnalyticsEvents`, só com parâmetros que respeitem as regras acima.
2. Chame `track('nome', { ... })` logo depois da chamada que deu certo.
3. Atualize a tabela acima.

### Configurar no painel do GA (uma vez)

- **Eventos-chave** (Admin > Eventos): `sign_up`, `org_created`, `quote_created`, `quote_pdf_downloaded`, `share` e `purchase`.
- **Dimensões personalizadas** (Admin > Definições personalizadas):
  - de usuário: `user_role` e `plan_status`;
  - de evento: `mode`, `doc_type`, `to`, `plan`, `direction`, `kind` e `dataset`.
    Sem isso, os parâmetros chegam, mas não aparecem nos relatórios.
- **Funil de ativação** (Explorar > Exploração de funil): `sign_up` → `org_created` → `quote_created` → `quote_pdf_downloaded` ou `share` → `purchase`.
- **Conferir na hora**: abra o site com `?debug_mode=true` ou com a extensão Google Analytics Debugger e veja os eventos em Admin > DebugView.
