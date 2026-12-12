import type { Organization } from '../api/organizations'

/**
 * Regra de acesso da assinatura — o espelho de `org_has_access` no banco (migration 040), que é
 * quem de fato bloqueia as gravações. Aqui só decide o que a interface mostra (banner, modal).
 */
export type BillingOrg = Pick<
  Organization,
  | 'billing_exempt'
  | 'subscription_status'
  | 'past_due_since'
  | 'trial_ends_at'
  | 'current_period_end'
  | 'cancel_at_period_end'
  | 'plan_interval'
  | 'plan_amount'
  | 'card_last4'
>

export type Interval = 'month' | 'year'

export const PLANS: Record<Interval, { amount: number; label: string; per: string }> = {
  month: { amount: 49.9, label: 'Mensal', per: '/mês' },
  year: { amount: 399.9, label: 'Anual', per: '/ano' },
}

/** O que a assinatura dá: mesma lista na página de planos e no bloqueio. */
export const PLAN_FEATURES = [
  'Produtos, orçamentos e pedidos sem limite',
  'PDF do orçamento com a sua marca',
  'Clientes, vendedores e comissões',
  'Contas a pagar e a receber, caixa e lembretes',
  'Equipe com papéis de acesso',
]

export const TRIAL_DAYS = 7
export const GRACE_DAYS = 7

const DAY_MS = 86_400_000

export type Banner = 'trial' | 'past_due' | 'ending' | null

export type BillingAccess = {
  allowed: boolean
  exempt: boolean
  banner: Banner
  /** Dias até o fim do teste (arredonda para cima). */
  trialDaysLeft: number | null
  /** Dias de carência que restam com o pagamento em atraso. */
  graceDaysLeft: number | null
}

const daysUntil = (end: number, now: Date) => Math.max(0, Math.ceil((end - now.getTime()) / DAY_MS))

export function billingAccess(org: BillingOrg, now: Date = new Date()): BillingAccess {
  const base = { exempt: false, trialDaysLeft: null, graceDaysLeft: null }
  if (org.billing_exempt) return { ...base, allowed: true, exempt: true, banner: null }

  switch (org.subscription_status) {
    case 'trialing':
      return {
        ...base,
        allowed: true,
        banner: 'trial',
        trialDaysLeft: org.trial_ends_at ? daysUntil(Date.parse(org.trial_ends_at), now) : null,
      }
    case 'active':
      return { ...base, allowed: true, banner: org.cancel_at_period_end ? 'ending' : null }
    case 'past_due': {
      const since = org.past_due_since ? Date.parse(org.past_due_since) : now.getTime()
      const graceEnd = since + GRACE_DAYS * DAY_MS
      const allowed = graceEnd > now.getTime()
      return {
        ...base,
        allowed,
        banner: allowed ? 'past_due' : null,
        graceDaysLeft: allowed ? daysUntil(graceEnd, now) : 0,
      }
    }
    default:
      return { ...base, allowed: false, banner: null }
  }
}

const DATE = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

/** dd/mm/aaaa no horário de São Paulo. */
export function billingDate(iso: string | null | undefined): string {
  return iso ? DATE.format(new Date(iso)) : ''
}

/** Centavos do Stripe -> reais (para `money`). */
export function planAmount(org: Pick<BillingOrg, 'plan_amount' | 'plan_interval'>): number {
  if (org.plan_amount != null) return org.plan_amount / 100
  return PLANS[(org.plan_interval as Interval | null) ?? 'month'].amount
}

export const STATUS_LABEL: Record<string, string> = {
  none: 'Sem assinatura',
  trialing: 'Teste grátis',
  active: 'Ativa',
  past_due: 'Pagamento pendente',
  canceled: 'Cancelada',
  unpaid: 'Não paga',
  incomplete: 'Incompleta',
}

export const daysWord = (n: number) => (n === 1 ? '1 dia' : `${n} dias`)
