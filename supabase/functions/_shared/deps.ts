import type {
  BillingDeps,
  Email,
  OrgInfo,
  StripeSubscription,
  SubscriptionMirror,
} from './billing.ts'
import { stripe } from './stripe.ts'
import { admin, billingOrg } from './supabase.ts'

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await admin.rpc(name, args)
  if (error) throw new Error(`${name}: ${error.message}`)
  return data as T
}

/** Liga o handler puro (billing.ts) ao banco e ao Stripe de verdade. */
export function liveDeps(): BillingDeps {
  return {
    appUrl: Deno.env.get('APP_URL') ?? 'https://pricing.terahubs.com.br',
    now: () => new Date(),
    db: {
      beginEvent: (id, type) =>
        rpc<boolean>('billing_begin_event', { p_event_id: id, p_type: type }),
      finishEvent: async (id) => {
        await rpc('billing_finish_event', { p_event_id: id })
      },
      orgByCustomer: (customerId) =>
        rpc<string | null>('billing_org_by_customer', { p_customer_id: customerId }),
      setCustomer: async (organizationId, customerId) => {
        await rpc('billing_set_customer', {
          p_organization_id: organizationId,
          p_customer_id: customerId,
        })
      },
      syncSubscription: (organizationId, m: SubscriptionMirror) =>
        rpc<string>('billing_sync_subscription', {
          p_organization_id: organizationId,
          p_customer_id: m.customerId || null,
          p_subscription_id: m.subscriptionId,
          p_status: m.status,
          p_interval: m.interval,
          p_amount: m.amount,
          p_trial_ends_at: m.trialEndsAt,
          p_current_period_end: m.currentPeriodEnd,
          p_cancel_at_period_end: m.cancelAtPeriodEnd,
          p_card_brand: m.cardBrand,
          p_card_last4: m.cardLast4,
        }),
      markPastDue: async (organizationId) => {
        await rpc('billing_mark_past_due', { p_organization_id: organizationId })
      },
      org: async (organizationId): Promise<OrgInfo | null> => {
        const org = await billingOrg(organizationId)
        return org
          ? {
              id: org.id,
              name: org.name,
              plan_interval: org.plan_interval,
              plan_amount: org.plan_amount,
              card_last4: org.card_last4,
            }
          : null
      },
      enqueueEmail: (organizationId, kind, dedupeKey, email: Email) =>
        rpc<boolean>('billing_enqueue_email', {
          p_organization_id: organizationId,
          p_kind: kind,
          p_dedupe_key: dedupeKey,
          p_subject: email.subject,
          p_html: email.html,
          p_text: email.text,
        }),
    },
    stripe: {
      retrieveSubscription: async (id) =>
        (await stripe.subscriptions.retrieve(id, {
          expand: ['default_payment_method'],
        })) as unknown as StripeSubscription,
    },
  }
}
