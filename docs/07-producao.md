# Produção: Supabase remoto + Vercel

## 1. Supabase remoto (`Tera Pricing`, ref `xjpmdbencredhzlgnylv`)

As 19 migrations de `supabase/migrations/` foram aplicadas (`supabase db push --remote --yes`),
**sem** `seed.sql` — decisão do usuário: o banco de produção nasce vazio, sem os usuários de
demonstração (`owner@tera.demo`/`operador@tera.demo`, senha fixa no código) nem dados fictícios.
Confirmado com `supabase migration list --remote`: local e remoto batem nas 19 migrations.

Isso inclui o bucket `org-assets` (Storage) e todas as RLS/RPCs — o projeto remoto está com o
mesmo schema, exatamente testado localmente (48 testes pgTAP) antes de subir.

**SMTP configurado** (Resend, domínio `terahubs.com.br` verificado, remetente
`naoresponda@terahubs.com.br`) — feito **direto no painel do Supabase**
(Authentication → SMTP Settings), não pelo `supabase/config.toml`/CLI: `supabase config push`
manda o arquivo inteiro, não só a seção de SMTP, e isso sobrescreveria outras configurações do
projeto remoto (site_url, MFA, Storage, tamanho do pooler) com valores de desenvolvimento local —
risco verificado com `supabase config diff` antes de decidir não usar essa rota. A chave da API do
Resend não está em nenhum arquivo do repositório, só no painel do Supabase.

`[auth.email.smtp]` em `config.toml` continua comentado de propósito, com uma nota explicando por
quê — não declarar isso evita que um `supabase config push` futuro tente reconciliar/sobrescrever
o que já está configurado manualmente no painel.

**Verificar manualmente no painel do Supabase** (o CLI não expõe isso): a aba **Advisors**
(segurança e performance) do projeto, conforme o checklist original (`docs/00-plano-de-arquitetura.md`
§9) — não há como rodar isso por CLI/API neste ambiente.

## 2. Variáveis de ambiente para o front (Vercel)

O projeto já está conectado à Vercel; faltava só o roteamento de SPA (`vercel.json`, adicionado
nesta fase — sem ele, abrir uma URL direta tipo `/products` dá 404, porque o React Router cuida das
rotas no cliente, não o servidor).

Configure em **Vercel → Project Settings → Environment Variables** (ambiente Production, e
Preview se quiser testar PRs antes de ir pra produção):

```
VITE_SUPABASE_URL=https://xjpmdbencredhzlgnylv.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_3RmhSuVnJL4_3e2trEJvwQ_RCYLTfBH
```

(a chave acima é a `publishable key`, equivalente moderna da `anon key` — segura para o front,
nunca a `secret`/`service_role`). Depois de configurar, um novo deploy (push no GitHub, já que a
Vercel está integrada ao repositório) usa essas variáveis.

São as duas únicas variáveis do front — a assinatura não entra aqui. As chaves do Stripe ficam
nas Edge Functions (`npx supabase secrets set`, modelo em `supabase/functions/.env.example`) e
três segredos ficam no Vault do banco; o passo a passo está em `docs/09-assinatura.md`.

## 3. O que falta pra considerar "em produção" de verdade

1. Criar a primeira empresa de verdade pelo onboarding (`/onboarding`), já contra o banco remoto.
2. ~~Configurar SMTP~~ — feito (ver seção 1).
3. Conferir os Advisors do Supabase no painel.
4. Domínio: `pricing.terahubs.com.br`, apontado pro projeto `tera-pricing` na Vercel via CNAME pra
   `cname.vercel-dns.com` (o domínio raiz `terahubs.com.br` continua na landing page, em outro
   projeto); DNS criado no Registro.br. Depois de validado, atualizar **Authentication → URL
   Configuration** no Supabase (`Site URL` e `Redirect URLs`) pro domínio real — hoje ainda aponta
   pra `localhost`, herdado do projeto recém-criado.
5. Cobrança: criar produto, preços e webhook na conta Stripe de produção
   (`node scripts/stripe-setup.mjs`), publicar as quatro funções de cobrança, gravar os secrets e
   os segredos do Vault, e rodar `npx supabase db push`. Tudo em `docs/09-assinatura.md`.
