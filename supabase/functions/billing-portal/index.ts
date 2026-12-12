// POST /functions/v1/billing-portal  { organizationId } -> { url }
// Portal do cliente do Stripe: trocar cartão, mensal <-> anual, cancelar e baixar faturas.
import { corsHeaders, fail, json, stripeFailure } from '../_shared/http.ts'
import { env, stripe } from '../_shared/stripe.ts'
import { billingOrg, isManager, requestUser } from '../_shared/supabase.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return fail(405, 'Método não permitido.')

  const user = await requestUser(req)
  if (!user) return fail(401, 'Entre novamente para continuar.')

  const body = (await req.json().catch(() => null)) as { organizationId?: unknown } | null
  const organizationId = body?.organizationId
  if (typeof organizationId !== 'string') return fail(400, 'Pedido inválido.')

  let customerId: string | null
  try {
    if (!(await isManager(organizationId, user.id))) {
      return fail(403, 'Só o proprietário ou um admin da empresa pode gerenciar a assinatura.')
    }
    customerId = (await billingOrg(organizationId))?.stripe_customer_id ?? null
  } catch (err) {
    console.error('billing-portal db error', (err as Error).message)
    return fail(500, 'Não foi possível abrir a assinatura agora.')
  }
  if (!customerId) return fail(409, 'A empresa ainda não tem assinatura.')

  try {
    // Configuração criada por scripts/stripe-setup.mjs; sem ela vale a padrão do painel.
    const configuration = Deno.env.get('STRIPE_PORTAL_CONFIGURATION') || undefined
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${env('APP_URL').replace(/\/+$/, '')}/settings?tab=billing`,
      locale: 'pt-BR',
      configuration,
    })
    return json({ url: session.url })
  } catch (err) {
    return stripeFailure(err)
  }
})
