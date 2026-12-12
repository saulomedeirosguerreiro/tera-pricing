import Stripe from 'npm:stripe@23.3.0'

// Versão da API fixada: mudanças do Stripe só entram quando atualizarmos de propósito.
export const STRIPE_API_VERSION = '2026-11-18.endive'

export function env(name: string): string {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`missing env ${name}`)
  return value
}

export const stripe = new Stripe(env('STRIPE_SECRET_KEY'), {
  apiVersion: STRIPE_API_VERSION,
  httpClient: Stripe.createFetchHttpClient(),
})

export const cryptoProvider = Stripe.createSubtleCryptoProvider()

export function priceFor(interval: 'month' | 'year'): string {
  return env(interval === 'month' ? 'STRIPE_PRICE_MONTHLY' : 'STRIPE_PRICE_YEARLY')
}
