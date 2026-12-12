import type { BillingOrg } from '../lib/billing/access'

/** Colunas da assinatura de uma empresa isenta (as que já existiam antes da cobrança). */
export const EXEMPT_BILLING = {
  billing_exempt: true,
  subscription_status: 'none',
  stripe_customer_id: null,
  stripe_subscription_id: null,
  plan_interval: null,
  plan_amount: null,
  trial_ends_at: null,
  current_period_end: null,
  cancel_at_period_end: false,
  had_trial: false,
  past_due_since: null,
  card_brand: null,
  card_last4: null,
} satisfies BillingOrg & Record<string, unknown>
