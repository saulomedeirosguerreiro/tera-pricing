# tera-pricing

Sistema inteligente de gestão de custos e precificação de produtos 3D, desenvolvido para calcular custos de produção, materiais, tempo de fabricação, mão de obra, despesas operacionais e margens de lucro, gerando preços de venda estratégicos e sustentáveis.

Em reconstrução como SaaS multiempresa (React + TypeScript + Vite + Tailwind + Supabase). O esboço original de telas/fórmulas está preservado em `docs/esboco-original.html`; o plano de arquitetura e o banco de dados estão documentados em `docs/`.

## Pré-requisitos

- [Node.js](https://nodejs.org/) 24+
- [Docker](https://www.docker.com/) (para o Supabase local)
- [Supabase CLI](https://supabase.com/docs/guides/cli) (`brew install supabase/tap/supabase`)

## Setup

```bash
npm install
supabase start        # sobe o Postgres local + Auth + Storage via Docker
cp .env.example .env.local   # preencha com a API URL / anon key que o comando acima imprimiu
npm run dev
```

## Scripts

| Comando                                   | O que faz                            |
| ----------------------------------------- | ------------------------------------ |
| `npm run dev`                             | Servidor de desenvolvimento (Vite)   |
| `npm run build`                           | Build de produção                    |
| `npm run preview`                         | Serve o build de produção localmente |
| `npm run lint` / `npm run lint:fix`       | ESLint                               |
| `npm run typecheck`                       | `tsc` sem emitir arquivos            |
| `npm run format` / `npm run format:check` | Prettier                             |
| `npm test` / `npm run test:watch`         | Vitest                               |

## Banco de dados (Supabase)

| Comando                                                         | O que faz                                         |
| --------------------------------------------------------------- | ------------------------------------------------- |
| `supabase start` / `supabase stop`                              | Liga/desliga o stack local (Docker)               |
| `supabase db reset`                                             | Reaplica todas as migrations + `seed.sql` do zero |
| `supabase test db --local`                                      | Roda os testes de RLS (pgTAP)                     |
| `supabase gen types typescript --local > src/types/database.ts` | Regera os tipos TS a partir do schema local       |

Veja `docs/00-plano-de-arquitetura.md` (Fase 0) e `docs/01-banco-de-dados.md` (Fase 1) para o schema completo, as policies de RLS e as decisões de arquitetura.
