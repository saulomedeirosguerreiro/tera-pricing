// POST /functions/v1/stripe-webhook (público; sem JWT). Só aceita eventos com assinatura válida
// (STRIPE_WEBHOOK_SECRET) e trata cada um uma vez (stripe_events). Um erro responde 500 e o
// Stripe reenvia o evento.
import { handleEvent, type StripeEvent } from '../_shared/billing.ts'
import { liveDeps } from '../_shared/deps.ts'
import { fail, json } from '../_shared/http.ts'
import { cryptoProvider, env, stripe } from '../_shared/stripe.ts'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return fail(405, 'Método não permitido.')
  const signature = req.headers.get('stripe-signature')
  if (!signature) return fail(400, 'Assinatura ausente.')

  const raw = await req.text()
  let event: StripeEvent
  try {
    event = (await stripe.webhooks.constructEventAsync(
      raw,
      signature,
      env('STRIPE_WEBHOOK_SECRET'),
      undefined,
      cryptoProvider,
    )) as unknown as StripeEvent
  } catch {
    return fail(400, 'Assinatura inválida.')
  }

  try {
    const result = await handleEvent(event, liveDeps())
    return json({ received: true, result })
  } catch (err) {
    console.error('webhook failed', event.type, event.id, (err as Error).message)
    return fail(500, 'Falha ao processar o evento.')
  }
})
