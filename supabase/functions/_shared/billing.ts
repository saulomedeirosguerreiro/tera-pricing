/**
 * Assinatura: regras e textos sem dependência de runtime (roda no Deno das Edge Functions e no
 * Vitest). O Stripe é a fonte da verdade; aqui só se monta o que é enviado a ele e se traduz o
 * que ele manda para o espelho do banco (migration 040).
 */

export type Interval = 'month' | 'year'

export const TRIAL_DAYS = 7

export const PLANS: Record<Interval, { amount: number; label: string; lookupKey: string }> = {
  month: { amount: 4990, label: 'mensal', lookupKey: 'tera_monthly' },
  year: { amount: 39990, label: 'anual', lookupKey: 'tera_yearly' },
}

const TZ = 'America/Sao_Paulo'
const MONEY = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const DATE = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TZ,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

/** 4990 -> "R$ 49,90" */
export function brl(cents: number): string {
  return MONEY.format(cents / 100)
}

/** dd/mm/aaaa no horário de São Paulo. */
export function dateBR(date: Date): string {
  return DATE.format(date)
}

export function isInterval(value: unknown): value is Interval {
  return value === 'month' || value === 'year'
}

const DAY_MS = 86_400_000

/** Dias inteiros que faltam para o fim do teste (arredonda para cima; nunca negativo). */
export function trialDaysLeft(trialEndsAt: Date | null, now: Date = new Date()): number | null {
  if (!trialEndsAt) return null
  return Math.max(0, Math.ceil((trialEndsAt.getTime() - now.getTime()) / DAY_MS))
}

/** Texto acima do botão do Checkout: deixa claro quanto e quando será cobrado. */
export function checkoutSubmitMessage(interval: Interval, trial: boolean, now: Date): string {
  const plan = PLANS[interval]
  if (trial) {
    const chargeOn = new Date(now.getTime() + TRIAL_DAYS * DAY_MS)
    return (
      `Hoje você paga ${brl(0)}. Em ${dateBR(chargeOn)} será cobrado ${brl(plan.amount)} ` +
      `(${plan.label}) neste cartão. Cancele antes disso, sem custo.`
    )
  }
  return (
    `Hoje será cobrado ${brl(plan.amount)} (${plan.label}) neste cartão, e depois a cada ` +
    `${interval === 'month' ? 'mês' : 'ano'}, automaticamente. Cancele quando quiser.`
  )
}

export type CheckoutInput = {
  organizationId: string
  customerId: string
  interval: Interval
  priceId: string
  trial: boolean
  appUrl: string
  now: Date
}

/** Parâmetros de `stripe.checkout.sessions.create` (API 2026-11-18). */
export function checkoutParams(input: CheckoutInput) {
  const app = input.appUrl.replace(/\/+$/, '')
  return {
    mode: 'subscription' as const,
    customer: input.customerId,
    client_reference_id: input.organizationId,
    allowed_payment_method_types: ['card'],
    payment_method_collection: 'always' as const,
    line_items: [{ price: input.priceId, quantity: 1 }],
    locale: 'pt-BR' as const,
    metadata: { organization_id: input.organizationId },
    subscription_data: {
      metadata: { organization_id: input.organizationId },
      ...(input.trial ? { trial_period_days: TRIAL_DAYS } : {}),
    },
    custom_text: {
      submit: { message: checkoutSubmitMessage(input.interval, input.trial, input.now) },
    },
    success_url: `${app}/billing?checkout=ok`,
    cancel_url: `${app}/billing`,
  }
}

// ---------------------------------------------------------------- what Stripe sends

/** Só os campos que usamos de uma Subscription (com `default_payment_method` expandido ou não). */
export type StripeSubscription = {
  id: string
  customer: string | { id: string }
  status: string
  cancel_at_period_end: boolean
  /** Desde a API 2026-11-18 é aqui que o cancelamento agendado aparece. */
  cancel_at?: number | null
  trial_end: number | null
  metadata?: Record<string, string> | null
  default_payment_method?:
    | string
    | { card?: { brand?: string | null; last4?: string | null } | null }
    | null
  items: {
    data: Array<{
      current_period_end: number
      price: { unit_amount: number | null; recurring: { interval: string } | null }
    }>
  }
}

export type SubscriptionMirror = {
  organizationId: string | null
  customerId: string
  subscriptionId: string
  status: string
  interval: Interval | null
  amount: number | null
  trialEndsAt: string | null
  currentPeriodEnd: string | null
  cancelAtPeriodEnd: boolean
  cardBrand: string | null
  cardLast4: string | null
}

const iso = (seconds: number | null | undefined) =>
  seconds ? new Date(seconds * 1000).toISOString() : null

export function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null
  return typeof value === 'string' ? value : value.id
}

/**
 * A assinatura já tem fim marcado? A API 2026-11-18 deixou de levantar `cancel_at_period_end` ao
 * cancelar pelo portal: o fim agendado vai em `cancel_at`. Ler só o campo antigo faz o app achar
 * que nada foi cancelado — o banner não muda e o botão de cancelar continua oferecido.
 */
export function cancelScheduled(sub: StripeSubscription): boolean {
  return sub.cancel_at_period_end || sub.cancel_at != null
}

export function subscriptionMirror(sub: StripeSubscription): SubscriptionMirror {
  const item = sub.items.data[0]
  const interval = item?.price.recurring?.interval
  const card =
    sub.default_payment_method && typeof sub.default_payment_method === 'object'
      ? sub.default_payment_method.card
      : null
  return {
    organizationId: sub.metadata?.organization_id ?? null,
    customerId: idOf(sub.customer) ?? '',
    subscriptionId: sub.id,
    status: sub.status,
    interval: isInterval(interval) ? interval : null,
    amount: item?.price.unit_amount ?? null,
    trialEndsAt: iso(sub.trial_end),
    currentPeriodEnd: iso(item?.current_period_end),
    cancelAtPeriodEnd: cancelScheduled(sub),
    cardBrand: card?.brand ?? null,
    cardLast4: card?.last4 ?? null,
  }
}

/**
 * O portal recusa a tela de cancelamento quando não há o que cancelar: assinatura já encerrada ou
 * já agendada para encerrar. Em vez de deixar o Stripe devolver um erro cru, respondemos o que de
 * fato está valendo. `null` quer dizer que o fluxo pode abrir.
 */
export function cancelFlowBlock(sub: StripeSubscription): { message: string } | null {
  if (sub.status === 'canceled' || sub.status === 'incomplete_expired') {
    return { message: 'Esta assinatura já foi cancelada. Atualizamos a situação aqui.' }
  }
  if (cancelScheduled(sub)) {
    const end =
      sub.cancel_at ??
      (sub.status === 'trialing' ? sub.trial_end : sub.items.data[0]?.current_period_end)
    const until = end ? ` O acesso vai até ${dateBR(new Date(end * 1000))}.` : ''
    return { message: `O cancelamento já está agendado e não haverá nova cobrança.${until}` }
  }
  return null
}

export type StripeInvoice = {
  id: string
  customer: string | { id: string } | null
  amount_paid: number
  amount_due: number
  hosted_invoice_url?: string | null
  parent?: { subscription_details?: { subscription: string | { id: string } } | null } | null
}

export function invoiceSubscriptionId(invoice: StripeInvoice): string | null {
  return idOf(invoice.parent?.subscription_details?.subscription)
}

export type StripeEvent = {
  id: string
  type: string
  data: { object: Record<string, unknown> }
}

// ---------------------------------------------------------------- e-mails

export type Email = { subject: string; html: string; text: string }

export type OrgInfo = {
  id: string
  name: string
  plan_interval: Interval | null
  plan_amount: number | null
  card_last4: string | null
}

const esc = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function layout(appUrl: string, org: string, title: string, paragraphs: string[], button?: { label: string; path: string }): string {
  const app = appUrl.replace(/\/+$/, '')
  return (
    '<div style="font-family:Inter,Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0a1633">' +
    `<p style="margin:0;color:#5b6577;font-size:13px">Tera · ${esc(org)}</p>` +
    `<h1 style="margin:4px 0 16px;font-size:20px">${esc(title)}</h1>` +
    paragraphs.map((p) => `<p style="margin:0 0 12px;font-size:14px;line-height:1.5">${p}</p>`).join('') +
    (button
      ? `<p style="margin:20px 0 0"><a href="${esc(app + button.path)}" style="display:inline-block;background:#0a1633;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:10px">${esc(button.label)}</a></p>`
      : '') +
    '<p style="margin:28px 0 0;color:#5b6577;font-size:12px">Você recebe este e-mail porque sua empresa assina o Tera.</p></div>'
  )
}

const plain = (html: string) =>
  html
    .replace(/<\/(p|h1|li)>/g, '\n')
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

function email(appUrl: string, org: string, subject: string, title: string, paragraphs: string[], button?: { label: string; path: string }): Email {
  const html = layout(appUrl, org, title, paragraphs, button)
  const app = appUrl.replace(/\/+$/, '')
  return {
    subject,
    html,
    text: plain(html) + (button ? `\n\n${button.label}: ${app}${button.path}` : ''),
  }
}

const BILLING_PATH = '/settings?tab=billing'

function planText(org: OrgInfo): string {
  const interval = org.plan_interval ?? 'month'
  const amount = org.plan_amount ?? PLANS[interval].amount
  return `${brl(amount)} (${PLANS[interval].label})`
}

const cardText = (org: OrgInfo) => (org.card_last4 ? ` no cartão final ${esc(org.card_last4)}` : '')

export function welcomeEmail(org: OrgInfo, trialEndsAt: Date, appUrl: string): Email {
  return email(
    appUrl,
    org.name,
    'Bem-vindo ao Tera: seus 7 dias grátis começaram',
    'Seu teste grátis começou',
    [
      `Você tem acesso completo até <strong>${dateBR(trialEndsAt)}</strong>. Depois disso, a assinatura de ${planText(org)} é cobrada${cardText(org)}, automaticamente.`,
      '<strong>Para começar:</strong><br>1. Em Configurações › Modelos de operação, informe o custo da impressora, energia e mão de obra.<br>2. Cadastre um produto com o tempo e o filamento do fatiador.<br>3. Crie o primeiro orçamento e envie o PDF para o cliente.',
      'Se não quiser continuar, cancele antes do fim do teste e nada será cobrado.',
    ],
    { label: 'Abrir o Tera', path: '/' },
  )
}

export function trialEndingEmail(org: OrgInfo, trialEndsAt: Date, appUrl: string, second: boolean): Email {
  const yearly = org.plan_interval === 'year'
  const amount = brl(org.plan_amount ?? PLANS[org.plan_interval ?? 'month'].amount)
  return email(
    appUrl,
    org.name,
    second ? `Amanhã termina seu teste grátis do Tera` : `Seu teste grátis do Tera termina em ${dateBR(trialEndsAt)}`,
    second ? 'Seu teste termina amanhã' : 'Seu teste grátis está terminando',
    [
      `Em <strong>${dateBR(trialEndsAt)}</strong> será cobrado <strong>${amount}</strong>${cardText(org)}${yearly ? ', de uma vez, pelo plano anual (12 meses)' : ', referente ao plano mensal'}.`,
      'Para trocar o cartão, mudar entre mensal e anual ou cancelar sem custo, use "Gerenciar assinatura".',
    ],
    { label: 'Gerenciar assinatura', path: BILLING_PATH },
  )
}

export function paymentPaidEmail(org: OrgInfo, amountPaid: number, nextChargeAt: Date | null, appUrl: string, invoiceUrl?: string | null): Email {
  return email(
    appUrl,
    org.name,
    `Pagamento confirmado: ${brl(amountPaid)}`,
    'Pagamento confirmado',
    [
      `Recebemos ${brl(amountPaid)}${cardText(org)}. Obrigado por assinar o Tera.`,
      nextChargeAt ? `A próxima cobrança será em ${dateBR(nextChargeAt)}.` : '',
      invoiceUrl ? `<a href="${esc(invoiceUrl)}">Ver recibo</a>` : 'O recibo fica em Configurações › Assinatura › Gerenciar assinatura.',
    ].filter(Boolean),
    { label: 'Ver assinatura', path: BILLING_PATH },
  )
}

export function paymentFailedEmail(org: OrgInfo, amountDue: number, appUrl: string): Email {
  return email(
    appUrl,
    org.name,
    'Não conseguimos cobrar seu cartão',
    'Não conseguimos cobrar seu cartão',
    [
      `A cobrança de ${brl(amountDue)}${cardText(org)} foi recusada. Vamos tentar de novo nos próximos dias.`,
      'Atualize o cartão para evitar o bloqueio: o acesso continua liberado por até 7 dias.',
    ],
    { label: 'Atualizar cartão', path: BILLING_PATH },
  )
}

export function renewalReminderEmail(org: OrgInfo, renewsAt: Date, amount: number, appUrl: string): Email {
  return email(
    appUrl,
    org.name,
    `Sua assinatura anual do Tera renova em ${dateBR(renewsAt)}`,
    'Renovação anual chegando',
    [
      `Em <strong>${dateBR(renewsAt)}</strong> a assinatura anual será renovada e cobrada em <strong>${brl(amount)}</strong>${cardText(org)}, de uma vez.`,
      'Para trocar o cartão, mudar para o plano mensal ou cancelar, use "Gerenciar assinatura".',
    ],
    { label: 'Gerenciar assinatura', path: BILLING_PATH },
  )
}

// ---------------------------------------------------------------- webhook

export type BillingDeps = {
  appUrl: string
  now: () => Date
  db: {
    beginEvent(id: string, type: string): Promise<boolean>
    finishEvent(id: string): Promise<void>
    orgByCustomer(customerId: string): Promise<string | null>
    setCustomer(organizationId: string, customerId: string): Promise<void>
    syncSubscription(organizationId: string, mirror: SubscriptionMirror): Promise<string>
    markPastDue(organizationId: string): Promise<void>
    org(organizationId: string): Promise<OrgInfo | null>
    enqueueEmail(organizationId: string, kind: string, dedupeKey: string, email: Email): Promise<boolean>
  }
  stripe: {
    /** Com `default_payment_method` expandido. */
    retrieveSubscription(id: string): Promise<StripeSubscription>
  }
}

export const HANDLED_EVENTS = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'customer.subscription.trial_will_end',
  'invoice.paid',
  'invoice.payment_failed',
  'invoice.upcoming',
] as const

export type HandleResult = 'duplicate' | 'ignored' | 'handled'

async function orgOf(deps: BillingDeps, sub: StripeSubscription): Promise<string | null> {
  return sub.metadata?.organization_id ?? (await deps.db.orgByCustomer(idOf(sub.customer) ?? ''))
}

/** Sincroniza a assinatura (sempre relida no Stripe) e manda as boas-vindas no início do teste. */
export async function syncFromStripe(deps: BillingDeps, subscriptionId: string, knownOrg?: string | null) {
  const sub = await deps.stripe.retrieveSubscription(subscriptionId)
  const organizationId = knownOrg ?? (await orgOf(deps, sub))
  if (!organizationId) return null
  const mirror = subscriptionMirror(sub)
  const previous = await deps.db.syncSubscription(organizationId, mirror)
  if (mirror.status === 'trialing' && previous !== 'trialing' && mirror.trialEndsAt) {
    const org = await deps.db.org(organizationId)
    if (org) {
      await deps.db.enqueueEmail(organizationId, 'welcome', `welcome:${sub.id}`,
        welcomeEmail(org, new Date(mirror.trialEndsAt), deps.appUrl))
    }
  }
  return { organizationId, sub, mirror }
}

/**
 * Trata um evento já verificado. Idempotente: um evento processado não é tratado de novo, e cada
 * e-mail tem chave própria. Um erro faz a função responder 500, e o Stripe reenvia.
 */
export async function handleEvent(event: StripeEvent, deps: BillingDeps): Promise<HandleResult> {
  if (!(HANDLED_EVENTS as readonly string[]).includes(event.type)) return 'ignored'
  if (!(await deps.db.beginEvent(event.id, event.type))) return 'duplicate'

  const object = event.data.object
  switch (event.type) {
    case 'checkout.session.completed': {
      const session = object as {
        mode?: string
        client_reference_id?: string | null
        metadata?: Record<string, string> | null
        customer?: string | { id: string } | null
        subscription?: string | { id: string } | null
      }
      const organizationId = session.client_reference_id ?? session.metadata?.organization_id ?? null
      const customerId = idOf(session.customer)
      const subscriptionId = idOf(session.subscription)
      if (session.mode !== 'subscription' || !organizationId) break
      if (customerId) await deps.db.setCustomer(organizationId, customerId)
      if (subscriptionId) await syncFromStripe(deps, subscriptionId, organizationId)
      break
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated': {
      await syncFromStripe(deps, (object as { id: string }).id)
      break
    }
    case 'customer.subscription.deleted': {
      const sub = object as unknown as StripeSubscription
      const organizationId = await orgOf(deps, sub)
      if (organizationId) {
        await deps.db.syncSubscription(organizationId, { ...subscriptionMirror(sub), status: 'canceled' })
      }
      break
    }
    case 'customer.subscription.trial_will_end': {
      const synced = await syncFromStripe(deps, (object as { id: string }).id)
      if (!synced || synced.mirror.status !== 'trialing' || synced.mirror.cancelAtPeriodEnd || !synced.mirror.trialEndsAt) break
      const org = await deps.db.org(synced.organizationId)
      if (org) {
        await deps.db.enqueueEmail(synced.organizationId, 'trial_ending', `trial_d4:${synced.sub.id}:${synced.mirror.trialEndsAt}`,
          trialEndingEmail(org, new Date(synced.mirror.trialEndsAt), deps.appUrl, false))
      }
      break
    }
    case 'invoice.paid': {
      const invoice = object as unknown as StripeInvoice
      const subscriptionId = invoiceSubscriptionId(invoice)
      if (!subscriptionId) break
      const synced = await syncFromStripe(deps, subscriptionId)
      if (!synced || invoice.amount_paid <= 0) break
      const org = await deps.db.org(synced.organizationId)
      if (org) {
        const next = synced.mirror.currentPeriodEnd ? new Date(synced.mirror.currentPeriodEnd) : null
        await deps.db.enqueueEmail(synced.organizationId, 'payment_paid', `paid:${invoice.id}`,
          paymentPaidEmail(org, invoice.amount_paid, synced.mirror.cancelAtPeriodEnd ? null : next, deps.appUrl, invoice.hosted_invoice_url))
      }
      // Ponto de extensão: emissão de NFS-e a partir da fatura paga (fora do escopo).
      break
    }
    case 'invoice.payment_failed': {
      const invoice = object as unknown as StripeInvoice
      const subscriptionId = invoiceSubscriptionId(invoice)
      const organizationId = subscriptionId
        ? (await syncFromStripe(deps, subscriptionId))?.organizationId ?? null
        : await deps.db.orgByCustomer(idOf(invoice.customer) ?? '')
      if (!organizationId) break
      await deps.db.markPastDue(organizationId)
      const org = await deps.db.org(organizationId)
      if (org) {
        await deps.db.enqueueEmail(organizationId, 'payment_failed', `failed:${invoice.id}`,
          paymentFailedEmail(org, invoice.amount_due, deps.appUrl))
      }
      break
    }
    case 'invoice.upcoming': {
      const invoice = object as unknown as StripeInvoice
      const subscriptionId = invoiceSubscriptionId(invoice)
      if (!subscriptionId) break
      const sub = await deps.stripe.retrieveSubscription(subscriptionId)
      const mirror = subscriptionMirror(sub)
      if (mirror.interval !== 'year' || mirror.status !== 'active' || mirror.cancelAtPeriodEnd || !mirror.currentPeriodEnd) break
      const organizationId = await orgOf(deps, sub)
      const org = organizationId ? await deps.db.org(organizationId) : null
      if (organizationId && org) {
        await deps.db.enqueueEmail(organizationId, 'renewal_reminder', `renewal:${sub.id}:${mirror.currentPeriodEnd}`,
          renewalReminderEmail(org, new Date(mirror.currentPeriodEnd), invoice.amount_due || (mirror.amount ?? PLANS.year.amount), deps.appUrl))
      }
      break
    }
  }

  await deps.db.finishEvent(event.id)
  return 'handled'
}

/** Segundo aviso (dia 6): testes que terminam em 24 a 48 h. */
export function secondReminderWindow(now: Date): { from: Date; to: Date } {
  return { from: new Date(now.getTime() + DAY_MS), to: new Date(now.getTime() + 2 * DAY_MS) }
}
