// POST /functions/v1/billing-sync  { organizationId } -> { status, hasAccess }
// Rede de segurança do webhook: relê a assinatura no Stripe e regrava o espelho na hora, para
// quem pagou não ficar preso esperando um evento que não chegou.
import { syncFromStripe } from '../_shared/billing.ts'
import { liveDeps } from '../_shared/deps.ts'
import { corsHeaders, fail, json, stripeFailure } from '../_shared/http.ts'
import { stripe } from '../_shared/stripe.ts'
import { billingOrg, isManager, requestUser } from '../_shared/supabase.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return fail(405, 'Método não permitido.')

  const user = await requestUser(req)
  if (!user) return fail(401, 'Entre novamente para continuar.')

  const body = (await req.json().catch(() => null)) as { organizationId?: unknown } | null
  const organizationId = body?.organizationId
  if (typeof organizationId !== 'string') return fail(400, 'Pedido inválido.')

  let subscriptionId: string | null
  let customerId: string | null
  try {
    if (!(await isManager(organizationId, user.id))) {
      return fail(403, 'Só o proprietário ou um admin da empresa pode gerenciar a assinatura.')
    }
    const org = await billingOrg(organizationId)
    subscriptionId = org?.stripe_subscription_id ?? null
    customerId = org?.stripe_customer_id ?? null
  } catch (err) {
    console.error('billing-sync db error', (err as Error).message)
    return fail(500, 'Não foi possível conferir a assinatura agora.')
  }
  if (!subscriptionId && !customerId) return fail(409, 'A empresa ainda não tem assinatura.')

  try {
    // Logo depois do Checkout o espelho ainda não tem o id da assinatura: achamos pelo customer.
    if (!subscriptionId && customerId) {
      const list = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 1 })
      subscriptionId = list.data[0]?.id ?? null
    }
    if (!subscriptionId) return json({ status: 'none', hasAccess: false })

    const synced = await syncFromStripe(liveDeps(), subscriptionId, organizationId)
    const status = synced?.mirror.status ?? 'none'
    return json({ status, hasAccess: status === 'trialing' || status === 'active' })
  } catch (err) {
    return stripeFailure(err, 'billing-sync')
  }
})
