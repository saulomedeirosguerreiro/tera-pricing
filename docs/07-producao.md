# Produção: Supabase remoto + Vercel

## 1. Supabase remoto (`Tera Pricing`, ref `xjpmdbencredhzlgnylv`)

As 19 migrations de `supabase/migrations/` foram aplicadas (`supabase db push --remote --yes`),
**sem** `seed.sql` — decisão do usuário: o banco de produção nasce vazio, sem os usuários de
demonstração (`owner@tera.demo`/`operador@tera.demo`, senha fixa no código) nem dados fictícios.
Confirmado com `supabase migration list --remote`: local e remoto batem nas 19 migrations.

Isso inclui o bucket `org-assets` (Storage) e todas as RLS/RPCs — o projeto remoto está com o
mesmo schema, exatamente testado localmente (48 testes pgTAP) antes de subir.

**Pendente, de propósito (decisão do usuário, "deixar pra depois"):** o Supabase Auth hospedado usa
um provedor de e-mail próprio com limite de envio baixíssimo (serve só pra teste). Confirmação de
cadastro e recuperação de senha funcionam, mas com esse limite, até configurar um SMTP de verdade
(Resend, Postmark, SendGrid etc.) no painel do projeto (Authentication → Settings → SMTP).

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

## 3. O que falta pra considerar "em produção" de verdade

1. Criar a primeira empresa de verdade pelo onboarding (`/onboarding`), já contra o banco remoto.
2. Configurar SMTP quando for usar com clientes reais (ver seção 1).
3. Conferir os Advisors do Supabase no painel.
4. Domínio: `pricing.terahubs.com.br`, apontado pro projeto `tera-pricing` na Vercel via CNAME pra
   `cname.vercel-dns.com` (o domínio raiz `terahubs.com.br` continua na landing page, em outro
   projeto). Configuração feita direto no painel da Vercel + DNS do domínio — fora do alcance do
   Claude Code nesta sessão (sem acesso a essas contas).
