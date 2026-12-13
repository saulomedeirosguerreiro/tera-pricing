# 09 — Assinatura (Stripe)

Plano único, cobrado em reais, só no cartão:

| Plano  | Valor     | Lookup key     |
| ------ | --------- | -------------- |
| Mensal | R$ 29,90  | `tera_monthly` |
| Anual  | R$ 300,00 | `tera_yearly`  |

O anual sai cerca de 16% mais barato que 12 mensalidades (R$ 358,80), o equivalente a R$ 25,00
por mês. Preço no Stripe é imutável: para mudar o valor, ajuste `PLANS` em
`supabase/functions/_shared/billing.ts` e `src/lib/billing/access.ts`, o `PRICES` do
`scripts/stripe-setup.mjs`, e rode o script — ele cria o preço novo e transfere o lookup key.

- **Teste grátis de 7 dias com cartão obrigatório.**
  - O Checkout é aberto com `mode=subscription`, `trial_period_days=7`, `payment_method_collection=always` e `allowed_payment_method_types=['card']`.
  - Depois do teste, o Stripe cobra sozinho.
- **Um teste por empresa.**
  - A empresa perde o direito quando já teve teste (`had_trial`).
  - Também perde quando o CNPJ dela (14 dígitos) já usou um teste em outra empresa (`trial_registry`).
  - Também perde quando o Customer já teve assinatura antes. Quem volta depois de cancelar paga no ato.
- **Cancelar durante o teste não cobra nada.** O portal cancela no fim do período (`at_period_end`), e o acesso vai até o último dia do teste.
  - Desde a API `2026-11-18`, o Stripe marca esse fim em `cancel_at` e deixa `cancel_at_period_end` em `false`. Quem decide é `cancelScheduled()`, que olha os dois: ler só a flag antiga fazia o app achar que nada tinha sido cancelado.
- **Se a confirmação não chegar:** o webhook é a via normal, mas o app não depende só dele. Na volta do Checkout, passados 6 s sem acesso, a tela pergunta ao Stripe sozinha (`billing-sync`), e há o botão "Verificar agora"; no modal de bloqueio existe "Já paguei, verificar". Útil quando o endpoint responde 400 (segredo de assinatura trocado) ou o evento se perde.
- **Na volta do portal** a conferência é automática: o `return_url` traz `portal=ok` e Configurações › Assinatura chama o `billing-sync` antes de desenhar a tela. Sem isso, quem acabou de cancelar via a situação de antes, com o botão de cancelar ainda ali. A mesma aba tem o botão "Verificar agora", e qualquer falha ao abrir o portal dispara a conferência sozinha.
- **Onde se cancela:** o botão "Cancelar assinatura" (Configurações › Assinatura e Meu perfil) avisa até quando o acesso vale e abre a sessão do portal já na tela de cancelamento (`flow_data: subscription_cancel`). Reativar é pelo "Gerenciar assinatura".
  - Antes de abrir essa tela, a função relê a assinatura no Stripe: se já está cancelada ou agendada para cancelar (`cancelFlowBlock`), regrava o espelho e responde 409 com o que está valendo, em vez do erro genérico. Se mesmo assim o Stripe recusar o `flow_data`, a sessão é criada sem ele e a pessoa cancela pelo menu do portal.
- **Excluir a conta** é um pedido pelo WhatsApp, feito em Meu perfil › Encerrar conta: hoje a exclusão é manual (ver `docs/01-banco-de-dados.md:166` e a política de privacidade).
- **O Stripe é a fonte da verdade.** O banco só espelha a assinatura em `organizations`, nas colunas `subscription_status`, `plan_interval`, `plan_amount`, `trial_ends_at`, `current_period_end`, `cancel_at_period_end`, `had_trial`, `past_due_since`, `card_*`, `stripe_*` e `billing_exempt`.
  - Quem grava são as Edge Functions, pelas RPCs `billing_*`, que só o `service_role` executa.
  - O app não consegue alterar essas colunas: um trigger devolve 42501.

## 1. Quem tem acesso

A regra é `org_has_access(org)` no banco, espelhada em `src/lib/billing/access.ts`:

| Situação                                   | Acesso                                           |
| ------------------------------------------ | ------------------------------------------------ |
| `billing_exempt`                           | liberado (empresas que já existiam antes da 043) |
| `trialing`, `active`                       | liberado (inclusive com cancelamento agendado)   |
| `past_due` há menos de 7 dias              | liberado, com banner para atualizar o cartão     |
| `past_due` há 7 dias ou mais               | bloqueado                                        |
| `none`, `canceled`, `unpaid`, `incomplete` | bloqueado                                        |

**Bloqueado** quer dizer:

- **No banco**, toda gravação de usuário logado nas tabelas da empresa falha.
  - Vale para produtos, clientes, orçamentos, financeiro, vendas, equipe e o resto.
  - O erro é `subscription_inactive` com SQLSTATE `PT402`, e a API responde **HTTP 402**.
  - Uploads de fotos e documentos também são recusados. O logo continua liberado.
- **Leitura continua**, então dá para consultar e exportar.
- **Jobs (pg_cron) e o `service_role` não são afetados.**
- **Na criação da empresa**, os padrões gravados na mesma transação passam. A empresa nasce `none` e vai direto para `/billing`.
- **No app**, um modal que não fecha oferece "Assinar" (ou "Atualizar cartão"), "Exportar meus dados" (CSV), "Trocar de empresa" e "Sair". Operadores veem "Peça ao proprietário…".

Para **isentar** ou **voltar a cobrar** uma empresa, rode no SQL Editor:

```sql
begin;
set local app.billing_sync = 'on';
update organizations set billing_exempt = true where id = '<id da empresa>';   -- ou false
commit;
```

## 2. Peças

| Onde                                    | O quê                                                                                    |
| --------------------------------------- | ---------------------------------------------------------------------------------------- |
| `supabase/migrations/…043_billing.sql`  | espelho, bloqueio PT402, `stripe_events`, `trial_registry`, fila de e-mails, RPCs, crons |
| `supabase/functions/billing-checkout`   | `POST {organizationId, interval}` → URL do Checkout (dono/admin)                         |
| `supabase/functions/billing-portal`     | `POST {organizationId}` → URL do portal do cliente (dono/admin)                          |
| `supabase/functions/billing-sync`       | `POST {organizationId}` → relê a assinatura no Stripe e regrava o espelho (dono/admin)   |
| `supabase/functions/stripe-webhook`     | eventos do Stripe (sem JWT; valida a assinatura; idempotente)                            |
| `supabase/functions/billing-jobs`       | 2º aviso de fim de teste (chamado pelo pg_cron 1x por dia)                               |
| `supabase/functions/_shared/billing.ts` | regras, textos e `handleEvent` (testado no Vitest)                                       |
| `billing_status(org)` (RPC)             | o "GET /billing/status" do app                                                           |
| `/billing`, Configurações › Assinatura  | planos, banners, bloqueio e portal                                                       |
| `scripts/stripe-setup.mjs`              | cria produto, preços, portal e webhook no Stripe                                         |

O webhook trata estes eventos:

- `checkout.session.completed`
- `customer.subscription.created`, `customer.subscription.updated` e `customer.subscription.deleted`
- `customer.subscription.trial_will_end`
- `invoice.paid`
- `invoice.payment_failed`
- `invoice.upcoming`

O comportamento do webhook:

- **Idempotência:** cada evento é registrado em `stripe_events` e só é processado uma vez.
- **Falhas:** se der erro, a resposta é 500 e o Stripe reenvia.
- **Assinatura:** é sempre relida no Stripe com `default_payment_method` expandido (para o cartão final).

**E-mails** vão pela fila `outbound_emails`, cada um com uma chave única, então nada sai duplicado. O pg_cron envia a fila a cada 5 minutos pelo Resend, com a mesma chave `resend_api_key` do Vault. O destinatário é o e-mail da empresa ou, se não houver, os proprietários.

| E-mail                  | Quando                                                 |
| ----------------------- | ------------------------------------------------------ |
| Boas-vindas             | início do teste                                        |
| Fim do teste (1º aviso) | `trial_will_end`, 3 dias antes (dia 4)                 |
| Fim do teste (2º aviso) | `billing-jobs`, testes que terminam em 24–48 h (dia 6) |
| Pagamento confirmado    | `invoice.paid` com valor > 0                           |
| Cartão recusado         | `invoice.payment_failed` (começa a carência de 7 dias) |
| Renovação anual         | `invoice.upcoming` do plano anual (30 dias antes)      |

Além disso, o texto acima do botão do Checkout diz "Hoje você paga R$ 0,00. Em dd/mm/aaaa será cobrado R$ X (mensal|anual) neste cartão. Cancele antes disso, sem custo."

## 3. Variáveis

**Secrets das Edge Functions**, definidas com `npx supabase secrets set NOME=valor`. O modelo é `supabase/functions/.env.example`. Para rodar local, use `supabase/functions/.env`, que não é versionado.

| Nome                          | O quê                                                            |
| ----------------------------- | ---------------------------------------------------------------- |
| `STRIPE_SECRET_KEY`           | chave secreta do Stripe (teste ou produção)                      |
| `STRIPE_WEBHOOK_SECRET`       | segredo de assinatura do endpoint do webhook                     |
| `STRIPE_PRICE_MONTHLY`        | id do preço mensal (`tera_monthly`)                              |
| `STRIPE_PRICE_YEARLY`         | id do preço anual (`tera_yearly`)                                |
| `STRIPE_PORTAL_CONFIGURATION` | opcional: configuração do portal criada pelo script              |
| `APP_URL`                     | `https://pricing.terahubs.com.br`                                |
| `BILLING_JOBS_SECRET`         | valor aleatório; o mesmo vai no Vault como `billing_jobs_secret` |

**Vault**, configurado no SQL Editor. O `resend_api_key` já existe.

```sql
select vault.create_secret('https://<ref do projeto>.supabase.co', 'supabase_url');
select vault.create_secret('<mesmo valor de BILLING_JOBS_SECRET>', 'billing_jobs_secret');
```

Sem esses dois, o job diário (`run_billing_jobs`) não faz nada. Os outros e-mails saem normalmente.

## 4. Configurar o Stripe (primeiro em modo de teste)

1. **Rode o script** com a chave de teste. Ele cria o produto "Plano Mensalidade", os dois preços, a configuração do portal e o webhook, e imprime os ids e o `secrets set` pronto. O segredo do webhook só aparece na criação: copie na hora.
   ```bash
   STRIPE_SECRET_KEY=<chave de teste> node scripts/stripe-setup.mjs \
     --app-url https://pricing.terahubs.com.br \
     --webhook-url https://<ref>.supabase.co/functions/v1/stripe-webhook
   ```
2. **Configure o painel do Stripe:**
   - **Settings › Billing › Subscriptions and emails**
     - Ative **Smart Retries**.
     - Em "If all retries for a payment fail", escolha **cancel the subscription** ou **mark as unpaid**. Os dois bloqueiam o acesso.
     - Ative **Send emails about failed payments** e **Send emails when card payment method is about to expire**.
     - Ative **Send a reminder email 7 days before a free trial ends**. É opcional, porque o Tera já manda os seus avisos.
   - **Settings › Billing › Subscriptions and emails › Upcoming renewal events**: coloque **30 dias**. É isso que dispara `invoice.upcoming` para o lembrete do anual.
   - **Settings › Billing › Customer portal**: confira a configuração "Tera" criada pelo script.
     - Ela permite trocar o cartão, mudar entre mensal e anual, cancelar no fim do período e ver as faturas.
     - Preencha os links de termos e privacidade, se houver.
   - **Settings › Public details / Branding**: coloque nome, logo e cores do Tera. Aparecem no Checkout, no portal e nos recibos.
   - **Settings › Customer emails**: ative os recibos de pagamento bem-sucedido, se quiser o recibo do próprio Stripe além do e-mail do Tera.
3. **Defina as secrets e publique as funções:**
   ```bash
   npx supabase secrets set STRIPE_SECRET_KEY=<chave> STRIPE_WEBHOOK_SECRET=<segredo> \
     STRIPE_PRICE_MONTHLY=<id> STRIPE_PRICE_YEARLY=<id> STRIPE_PORTAL_CONFIGURATION=<id> \
     APP_URL=https://pricing.terahubs.com.br BILLING_JOBS_SECRET=<aleatório>
   npx supabase functions deploy billing-checkout billing-portal stripe-webhook billing-jobs
   npx supabase db push            # migration 043 (empresas atuais ficam isentas)
   ```
4. **Repita os passos 1 a 3 com a chave de produção** quando os testes passarem.

## 5. Testar local

- **Automáticos:**
  - `npx supabase test db`: `billing_test.sql` cobre a regra de acesso, o PT402, a idempotência, um teste por CNPJ, a fila e o cadastro.
  - `npm test`: cobre `_shared/billing.ts` (Checkout, mapeamento, cada evento com reentrega), `access.ts`, a tela de planos, os banners, o modal e a aba Assinatura.
- **Funções locais com a Stripe CLI** (instale em <https://docs.stripe.com/stripe-cli>):
  ```bash
  npx supabase functions serve --env-file supabase/functions/.env
  stripe listen --forward-to http://127.0.0.1:54321/functions/v1/stripe-webhook
  # o `listen` imprime um segredo de webhook: use-o em STRIPE_WEBHOOK_SECRET no .env local
  stripe trigger checkout.session.completed
  stripe trigger invoice.payment_failed
  ```
  Com o app em `npm run dev`, crie uma empresa nova e assine com o cartão de teste `4242 4242 4242 4242`, com qualquer data futura e qualquer CVC. Para testar recusa, use `4000 0000 0000 0341`: ele aceita no teste e recusa na cobrança.

## 6. Roteiro manual com test clock

Faça em modo de teste. Cada test clock simula o tempo de um cliente.

1. **Prepare o cliente no relógio.** Em Billing › Test clocks, crie um relógio na data de hoje e, dentro dele, um customer com o e-mail de uma empresa nova. No SQL local ou de staging, ligue esse customer à empresa:
   ```sql
   begin; set local app.billing_sync = 'on';
   update organizations set stripe_customer_id = '<cus_…>' where id = '<empresa>';
   commit;
   ```
   Depois, no Tera, clique em "Começar 7 dias grátis". O Checkout usa esse customer.
2. **Assine no Checkout** com `4242…`. O texto mostra R$ 0,00 hoje e a data da cobrança. Na volta, a tela espera a confirmação e entra no app. Confira:
   - o banner "Teste grátis: faltam 7 dias…";
   - o e-mail de boas-vindas;
   - `subscription_status = trialing`.
3. **Avance o relógio 4 dias.** Chegam `trial_will_end` e o e-mail "termina em dd/mm/aaaa". Avance mais 2 dias e rode `select run_billing_jobs();` (ou espere o cron das 09:00). Chega o segundo aviso.
4. **Avance para depois do 7º dia.** Chegam `invoice.paid` e o e-mail de pagamento confirmado. O status vira `active` e o banner some.
5. **Teste a recusa.** No portal, troque o cartão para `4000 0000 0000 0341` e avance até a próxima cobrança. Chega `invoice.payment_failed`. Confira:
   - o status vira `past_due`;
   - aparecem o banner e o e-mail de cartão recusado.

   Avance 7 dias: aparece o modal de bloqueio, e gravar dá 402. Volte ao cartão `4242` pelo portal: o pagamento passa e o acesso volta.

6. **Teste o cancelamento durante o teste.** Use uma empresa nova com outro relógio. Cancele no portal durante o teste e confira:
   - o banner diz que nada será cobrado;
   - ao avançar além do 7º dia, chega `customer.subscription.deleted` sem cobrança;
   - o status vira `canceled` e o modal aparece.

   Assine de novo: não há novo teste, e a cobrança é imediata.

7. **Teste o anual.** Assine o anual e avance até 30 dias antes da renovação. Chegam `invoice.upcoming` e o e-mail de renovação com o valor total.
8. **Teste a idempotência.** No painel, em Developers › Webhooks › evento › Resend, reenvie um evento. A função responde `duplicate`, e nada muda nem sai e-mail.

## 7. Fora do escopo

- **NFS-e.** O ponto de extensão é `invoice.paid` em `handleEvent`, onde há um comentário marcando o lugar.
- **Pix e boleto.** Só cartão.
- **Mais de um plano ou cupons.**
