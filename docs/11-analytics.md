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
