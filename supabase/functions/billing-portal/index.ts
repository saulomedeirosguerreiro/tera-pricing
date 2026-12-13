// POST /functions/v1/billing-portal  { organizationId, flow? } -> { url }
// Portal do cliente do Stripe: trocar cartão, mensal <-> anual, cancelar e baixar faturas.
// Com flow: 'cancel', a sessão abre direto na tela de cancelamento em vez do menu do portal.
import { cancelFlowBlock, subscriptionMirror } from '../_shared/billing.ts'
import { liveDeps } from '../_shared/deps.ts'
import { corsHeaders, fail, json, stripeFailure } from '../_shared/http.ts'
import { env, stripe } from '../_shared/stripe.ts'
import { billingOrg, isManager, requestUser } from '../_shared/supabase.ts'

const CANCELED = 'Esta assinatura já foi cancelada. Atualizamos a situação aqui.'

/**
 * Antes de abrir a tela de cancelamento, confere no Stripe se ainda há o que cancelar. Quando não
 * há, regrava o espelho (o app estava mostrando uma situação velha) e devolve o que dizer.
 */
async function cancelGuard(subscriptionId: string, organizationId: string) {
  const deps = liveDeps()
  let sub
  try {
    sub = await deps.stripe.retrieveSubscription(subscriptionId)
  } catch (err) {
    if ((err as { code?: string }).code !== 'resource_missing') throw err
    console.error('billing-portal: assinatura não existe mais no Stripe', subscriptionId)
    return { message: CANCELED }
  }
  const blocked = cancelFlowBlock(sub)
  if (blocked) await deps.db.syncSubscription(organizationId, subscriptionMirror(sub))
  return blocked
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return fail(405, 'Método não permitido.')

  const user = await requestUser(req)
  if (!user) return fail(401, 'Entre novamente para continuar.')

  const body = (await req.json().catch(() => null)) as {
    organizationId?: unknown
    flow?: unknown
  } | null
  const organizationId = body?.organizationId
  if (typeof organizationId !== 'string') return fail(400, 'Pedido inválido.')
  const cancelFlow = body?.flow === 'cancel'

  let customerId: string | null
  let subscriptionId: string | null = null
  try {
    if (!(await isManager(organizationId, user.id))) {
      return fail(403, 'Só o proprietário ou um admin da empresa pode gerenciar a assinatura.')
    }
    const org = await billingOrg(organizationId)
    customerId = org?.stripe_customer_id ?? null
    subscriptionId = org?.stripe_subscription_id ?? null
  } catch (err) {
    console.error('billing-portal db error', (err as Error).message)
    return fail(500, 'Não foi possível abrir a assinatura agora.')
  }
  if (!customerId) return fail(409, 'A empresa ainda não tem assinatura.')
  if (cancelFlow && !subscriptionId) return fail(409, 'A empresa não tem assinatura para cancelar.')

  try {
    // Configuração criada por scripts/stripe-setup.mjs; sem ela vale a padrão do painel.
    const configuration = Deno.env.get('STRIPE_PORTAL_CONFIGURATION') || undefined
    // O `portal=ok` faz a tela conferir a assinatura na volta, sem esperar o webhook.
    const returnUrl = `${env('APP_URL').replace(/\/+$/, '')}/settings?tab=billing&portal=ok`
    const params = {
      customer: customerId,
      return_url: returnUrl,
      locale: 'pt-BR' as const,
      configuration,
    }

    if (cancelFlow && subscriptionId) {
      const blocked = await cancelGuard(subscriptionId, organizationId)
      if (blocked) return fail(409, blocked.message)
    }
    const flowData =
      cancelFlow && subscriptionId
        ? {
            type: 'subscription_cancel' as const,
            subscription_cancel: { subscription: subscriptionId },
            after_completion: {
              type: 'redirect' as const,
              redirect: { return_url: returnUrl },
            },
          }
        : null

    try {
      const session = await stripe.billingPortal.sessions.create(
        flowData ? { ...params, flow_data: flowData } : params,
      )
      return json({ url: session.url })
    } catch (err) {
      if (!flowData) throw err
      // Rede final: sem a tela de cancelamento a pessoa ainda chega ao portal e cancela por lá.
      const e = err as { code?: string; message?: string }
      console.error('billing-portal: fluxo de cancelamento recusado', e?.code ?? '', e?.message ?? '')
      const session = await stripe.billingPortal.sessions.create(params)
      return json({ url: session.url })
    }
  } catch (err) {
    return stripeFailure(err, 'billing-portal')
  }
})
