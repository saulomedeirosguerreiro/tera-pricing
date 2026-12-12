# Fase 2b — Autenticação, onboarding, branding e equipe

Implementa auth por e-mail/senha, onboarding de empresa, branding (logo + cores) e gestão de
equipe/convites sobre o schema da Fase 1, contra o **stack local do Supabase** (Docker). Nada foi
escrito no projeto remoto (`xjpmdbencredhzlgnylv`).

## 1. O que foi adicionado ao schema (migrations novas, nenhuma migration antiga foi editada)

- `20261206000014_storage_org_assets.sql`: bucket `org-assets` (público para leitura — o PDF do
  orçamento é visto fora do app) com policies que restringem escrita por `organization_id` (1º
  segmento do path) e, dentro disso, o path `<org_id>/logo/*` só para `owner`/`admin` (branding),
  enquanto `<org_id>/products/*` e `<org_id>/customers/*` ficam abertos a qualquer membro — mesmo
  padrão de visibilidade das respectivas tabelas.
- `20261206000015_list_organization_members.sql`: RPC `list_organization_members(org_id)` —
  `auth.users` não é exposta via PostgREST, então a tela de equipe precisa dessa função
  (`SECURITY DEFINER`, com uma checagem explícita de `is_org_member()` dentro do corpo, já que ela
  lê através de `auth.users` que não tem RLS própria aqui) para mostrar e-mail + papel de cada
  membro.

## 2. Decisões tomadas nesta fase (sem perguntar, registradas para revisão)

1. **Sem confirmação de e-mail no cadastro** (revisto em 12/12/2026): `auth.email.enable_confirmations`
   fica `false` no local **e no projeto remoto**, então `signUp()` devolve a sessão na hora e a
   pessoa cai direto no onboarding. A tela de cadastro não tem mais etapa de confirmação nem
   reenvio; se um ambiente ligar a confirmação de novo, ela tenta `signInWithPassword` logo após
   o cadastro e, falhando, mostra a mensagem de `email not confirmed` de `src/lib/errors.ts`.
2. **Convite por link manual**: `create_invitation()` devolve o token em texto puro uma única vez;
   a tela de equipe mostra esse link com um botão "copiar", sem enviar e-mail automaticamente
   (decisão já confirmada na Fase 0).
3. **Formato da URL de convite**: `${origin}/invite/:token` — rota pública que exige login (mas
   não exige já pertencer a uma empresa) antes de chamar `accept_invitation`.
4. **O que um `operator` vê em Equipe/Branding**: a lista de membros é visível a qualquer papel
   (não é dado de custo/margem); o formulário de convite e a edição de logo/cores só aparecem
   para `owner`/`admin` — reforçado tanto na UI (campos escondidos) quanto no banco (RLS já
   bloqueava `operation_profiles` na Fase 1; esta fase adiciona o mesmo bloqueio para
   `organizations` UPDATE e para o path `logo/` do Storage).
5. **Slug da empresa**: gerado automaticamente a partir do nome + um sufixo aleatório de 5
   caracteres (`slugify()` em `src/lib/api/organizations.ts`), já que o onboarding desta fase não
   tem uma tela de "escolher endereço da empresa" — o slug ainda não aparece em nenhuma URL do
   app. Revisar se uma Fase futura expõe o slug publicamente.
6. **`config.toml`**: `auth.site_url` e `auth.additional_redirect_urls` passaram de
   `http://127.0.0.1:3000` (porta de um gerador antigo) para `http://localhost:5173` (porta real
   do Vite) + `http://localhost:5173/auth/update-password`, para o link de recuperação de senha
   funcionar no dev server local.

## 3. Como foi validado (de verdade, contra o stack local — não só mockado)

Subiu `supabase start` (Docker) e `npm run dev` (Vite), depois reproduziu cada chamada que a UI
faz, direto contra a API REST/Auth local com `curl`, inclusive lendo o e-mail de verdade no
Mailpit (`http://127.0.0.1:54324`):

1. Cadastro de um usuário (`/auth/v1/signup`) → sessão retornada imediatamente (confirmações
   desligadas localmente).
2. `create_organization_with_owner` → organização criada, owner tem a role certa,
   `organizations`/`organization_members` só mostram a empresa própria via RLS.
3. `create_invitation` (role `operator`) → cadastro do segundo usuário → `accept_invitation` →
   papel concedido foi exatamente `operator` (nunca escolhido pelo convidado).
4. Reenviar o mesmo token para `accept_invitation` → falha com `"invitation already used"`
   (uso único confirmado de verdade, não só no teste pgTAP).
5. `operator` lendo `operation_profiles` → `[]` (RLS filtra, não é erro de auth) · lendo
   `operation_profile_options` → vê `id`/`name` do perfil "Padrão" (resolve o mesmo conflito que
   o DBA já tinha resolvido na Fase 1, agora exercitado pela UI de verdade).
6. `list_organization_members` chamado pelo `operator` → retorna e-mail + papel dos dois membros
   (é o que a tela de Equipe usa).
7. Upload no bucket `org-assets`: `operator` tentando escrever em `<org>/logo/` → `403
AccessDenied`; `operator` escrevendo em `<org>/products/` → sucesso; `owner` escrevendo em
   `<org>/logo/` → sucesso; leitura anônima do objeto público → `200`.
8. `operator` tentando `PATCH organizations` (cor de marca) → `200` com `[]` (RLS filtra a linha,
   comportamento padrão do Postgres para `UPDATE` sob RLS — não é um erro, é zero linhas
   afetadas); `owner` fazendo o mesmo `PATCH` → sucesso, linha atualizada.
9. `resetPasswordForEmail` → e-mail chega no Mailpit com o link apontando para
   `http://localhost:5173/auth/update-password` (depois de reiniciar o stack para o `config.toml`
   novo ser lido pelo GoTrue — `supabase stop && supabase start`, necessário sempre que
   `[auth]` mudar).

Suite automatizada (Vitest): schemas de validação (login/cadastro/recuperação/onboarding/convite/
branding) e a montagem das rotas. Não automatizamos o fluxo ponta-a-ponta contra o Docker num
teste de CI nesta fase — rodar isso em CI exigiria subir o stack Supabase dentro do próprio
workflow (possível, mas é trabalho de infraestrutura de CI que decidimos não acoplar a esta fase);
o roteiro acima serve como checklist de regressão manual até lá.

## 4. Como reproduzir a validação manual

```bash
supabase start                 # stack local (Docker)
npm run dev                     # Vite em http://localhost:5173
# noutro terminal, ver e-mails capturados:
open http://127.0.0.1:54324      # Mailpit
```

Depois de qualquer mudança em `supabase/config.toml` (seção `[auth]` ou outras), é preciso
`supabase stop && supabase start` — `supabase db reset` reaplica migrations/seed mas **não**
recarrega a configuração dos containers de serviço (auth, storage etc.).

## 5. Perguntas em aberto para a Fase 2c

1. O slug da organização (item 2.5 acima) deveria ser escolhido pelo usuário no onboarding, ou
   continuar invisível/gerado?
2. ~~SMTP do projeto remoto~~ — feito: Resend configurado no painel (ver `docs/07-producao.md`).
   O e-mail transacional cobre recuperação de senha, convites e avisos de cobrança; o cadastro
   não envia mais e-mail de confirmação.
