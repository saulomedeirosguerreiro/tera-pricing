// Respostas HTTP das Edge Functions de cobrança: CORS para o app e erros em português, sem
// detalhes internos (nada de chave, cartão ou mensagem crua do Stripe).

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

export function fail(status: number, message: string): Response {
  return json({ error: message }, status)
}

/**
 * Erro do Stripe -> mensagem amigável. O log leva tipo, código, campo, id do pedido e a mensagem
 * da API (que não traz cartão nem chave): sem isso, um 502 genérico não diz o que recusou.
 */
export function stripeFailure(err: unknown, context = 'stripe'): Response {
  const e = err as { type?: string; code?: string; param?: string; requestId?: string; message?: string }
  console.error(
    `${context} error`,
    e?.type ?? 'unknown',
    e?.code ?? '',
    e?.param ?? '',
    e?.requestId ?? '',
    e?.message ?? '',
  )
  if (e?.type === 'StripeCardError') return fail(402, 'O cartão foi recusado. Tente outro cartão.')
  if (e?.type === 'StripeRateLimitError') {
    return fail(429, 'Muitas tentativas. Aguarde um instante e tente de novo.')
  }
  if (e?.type === 'StripeConnectionError') {
    return fail(503, 'Não foi possível falar com o Stripe agora. Tente de novo em instantes.')
  }
  return fail(502, 'Não foi possível abrir a cobrança agora. Tente de novo em instantes.')
}
