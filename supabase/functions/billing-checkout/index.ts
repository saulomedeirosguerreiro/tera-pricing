// POST /functions/v1/billing-checkout  { organizationId, interval: 'month' | 'year' } -> { url }
// Cria (ou reaproveita) o Customer da empresa e uma Checkout Session de assinatura só com cartão.
// O teste de 7 dias só entra se a empresa (e o CNPJ dela) nunca teve teste.
import { checkoutParams, isInterval } from '../_shared/billing.ts'
import { corsHeaders, fail, json, stripeFailure } from '../_shared/http.ts'
import { env, priceFor, stripe } from '../_shared/stripe.ts'
import { admin, billingOrg, type BillingOrg, isManager, requestUser } from '../_shared/supabase.ts'

const LIVE_STATUSES = ['trialing', 'active', 'past_due', 'unpaid']

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return fail(405, 'Método não permitido.')

  const user = await requestUser(req)
  if (!user) return fail(401, 'Entre novamente para continuar.')

  const body = (await req.json().catch(() => null)) as {
    organizationId?: unknown
    interval?: unknown
  } | null
  const organizationId = body?.organizationId
  const interval = body?.interval
  if (typeof organizationId !== 'string' || !isInterval(interval)) {
    return fail(400, 'Pedido inválido.')
  }

  let org: BillingOrg | null
  try {
    if (!(await isManager(organizationId, user.id))) {
      return fail(403, 'Só o proprietário ou um admin da empresa pode assinar.')
    }
    org = await billingOrg(organizationId)
  } catch (err) {
    console.error('billing-checkout db error', (err as Error).message)
    return fail(500, 'Não foi possível abrir a cobrança agora.')
  }
  if (!org) return fail(404, 'Empresa não encontrada.')
  if (org.exempt) return fail(409, 'Esta empresa não precisa de assinatura.')
  if (org.stripe_subscription_id && LIVE_STATUSES.includes(org.status)) {
    return fail(409, 'A empresa já tem uma assinatura. Use "Gerenciar assinatura".')
  }

  try {
    let customerId = org.stripe_customer_id
    let trial = org.trial_eligible
    if (!customerId) {
      const customer = await stripe.customers.create(
        {
          name: org.name,
          email: org.email ?? user.email ?? undefined,
          preferred_locales: ['pt-BR'],
          metadata: { organization_id: organizationId },
        },
        { idempotencyKey: `customer-${organizationId}` },
      )
      customerId = customer.id
      const { error } = await admin.rpc('billing_set_customer', {
        p_organization_id: organizationId,
        p_customer_id: customerId,
      })
      if (error) throw new Error(error.message)
    } else if (trial) {
      // Quem já assinou antes (mesmo Customer) vai direto para a cobrança.
      const previous = await stripe.subscriptions.list({
        customer: customerId,
        status: 'all',
        limit: 1,
      })
      if (previous.data.length > 0) trial = false
    }

    const session = await stripe.checkout.sessions.create(
      checkoutParams({
        organizationId,
        customerId,
        interval,
        priceId: priceFor(interval),
        trial,
        appUrl: env('APP_URL'),
        now: new Date(),
      }),
    )
    return json({ url: session.url })
  } catch (err) {
    return stripeFailure(err, 'billing-checkout')
  }
})
