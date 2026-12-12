#!/usr/bin/env node
/**
 * Configura o Stripe para a assinatura do Tera. Pode rodar quantas vezes quiser: reaproveita o
 * que já existe (preços pelos lookup keys, portal e webhook pelo metadata/URL).
 *
 *   STRIPE_SECRET_KEY=<chave secreta> node scripts/stripe-setup.mjs \
 *     [--app-url https://pricing.terahubs.com.br] \
 *     [--webhook-url https://<projeto>.supabase.co/functions/v1/stripe-webhook]
 *
 * Use a chave de TESTE primeiro; repita com a de produção quando for publicar. A chave vem só do
 * ambiente e nunca é impressa. O script mostra os ids para as secrets das funções.
 */
import Stripe from 'stripe'

const API_VERSION = '2026-11-18.endive'
const PRODUCT_NAME = 'Plano Mensalidade'
const PRICES = [
  {
    lookupKey: 'tera_monthly',
    amount: 4990,
    interval: 'month',
    nickname: 'Tera mensal',
    env: 'STRIPE_PRICE_MONTHLY',
  },
  {
    lookupKey: 'tera_yearly',
    amount: 39990,
    interval: 'year',
    nickname: 'Tera anual',
    env: 'STRIPE_PRICE_YEARLY',
  },
]
const WEBHOOK_EVENTS = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'customer.subscription.trial_will_end',
  'invoice.paid',
  'invoice.payment_failed',
  'invoice.upcoming',
]

function arg(name) {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : undefined
}

const key = process.env.STRIPE_SECRET_KEY
if (!key) {
  console.error('Defina STRIPE_SECRET_KEY no ambiente (chave secreta do Stripe).')
  process.exit(1)
}
const appUrl = (arg('app-url') ?? 'https://pricing.terahubs.com.br').replace(/\/+$/, '')
const webhookUrl = arg('webhook-url')
const stripe = new Stripe(key, { apiVersion: API_VERSION })
const mode = key.startsWith('sk_live') || key.startsWith('rk_live') ? 'PRODUÇÃO' : 'teste'

// ---------------------------------------------------------------- produto e preços
const existing = await stripe.prices.list({
  lookup_keys: PRICES.map((p) => p.lookupKey),
  expand: ['data.product'],
  limit: 10,
})
let product = existing.data.find((p) => p.product && typeof p.product === 'object')?.product
if (!product || product.deleted) {
  const found = await stripe.products.search({ query: "metadata['tera_plan']:'1'" })
  product = found.data[0]
}
if (!product) {
  product = await stripe.products.create({
    name: PRODUCT_NAME,
    description: 'Assinatura do Tera: precificação, orçamentos e financeiro para impressão 3D.',
    metadata: { tera_plan: '1' },
  })
  console.log(`Produto criado: ${product.id}`)
} else {
  console.log(`Produto: ${product.id}`)
}

const priceIds = {}
for (const spec of PRICES) {
  let price = existing.data.find((p) => p.lookup_key === spec.lookupKey)
  const matches =
    price &&
    price.active &&
    price.currency === 'brl' &&
    price.unit_amount === spec.amount &&
    price.recurring?.interval === spec.interval &&
    (typeof price.product === 'string' ? price.product : price.product.id) === product.id
  if (!matches) {
    // Preço não muda no Stripe: cria outro e passa o lookup key para ele.
    price = await stripe.prices.create({
      product: product.id,
      currency: 'brl',
      unit_amount: spec.amount,
      recurring: { interval: spec.interval },
      nickname: spec.nickname,
      lookup_key: spec.lookupKey,
      transfer_lookup_key: true,
    })
    console.log(`Preço criado (${spec.nickname}): ${price.id}`)
  }
  priceIds[spec.env] = price.id
}

// ---------------------------------------------------------------- portal do cliente
const portalFeatures = {
  customer_update: { enabled: true, allowed_updates: ['email', 'name', 'address', 'tax_id'] },
  invoice_history: { enabled: true },
  payment_method_update: { enabled: true },
  subscription_cancel: {
    enabled: true,
    mode: 'at_period_end',
    cancellation_reason: {
      enabled: true,
      options: ['too_expensive', 'missing_features', 'switched_service', 'unused', 'other'],
    },
  },
  subscription_update: {
    enabled: true,
    default_allowed_updates: ['price'],
    products: [
      {
        product: product.id,
        prices: [priceIds.STRIPE_PRICE_MONTHLY, priceIds.STRIPE_PRICE_YEARLY],
      },
    ],
    proration_behavior: 'create_prorations',
  },
}
const portalParams = {
  name: 'Tera',
  business_profile: { headline: 'Tera: gerencie sua assinatura' },
  default_return_url: `${appUrl}/settings?tab=billing`,
  features: portalFeatures,
  metadata: { tera_portal: '1' },
}
const configs = await stripe.billingPortal.configurations.list({ limit: 100 })
let portal = configs.data.find((c) => c.metadata?.tera_portal === '1' && c.active)
portal = portal
  ? await stripe.billingPortal.configurations.update(portal.id, portalParams)
  : await stripe.billingPortal.configurations.create(portalParams)
console.log(`Portal do cliente: ${portal.id}`)

// ---------------------------------------------------------------- webhook
if (webhookUrl) {
  const endpoints = await stripe.webhookEndpoints.list({ limit: 100 })
  const found = endpoints.data.find((e) => e.url === webhookUrl)
  if (found) {
    await stripe.webhookEndpoints.update(found.id, {
      enabled_events: WEBHOOK_EVENTS,
      disabled: false,
    })
    console.log(`Webhook atualizado: ${found.id} (o segredo é o mesmo de antes; veja no painel)`)
  } else {
    const created = await stripe.webhookEndpoints.create({
      url: webhookUrl,
      enabled_events: WEBHOOK_EVENTS,
      api_version: API_VERSION,
      description: 'Tera: assinatura',
    })
    console.log(`Webhook criado: ${created.id}`)
    console.log(
      'Segredo do webhook (STRIPE_WEBHOOK_SECRET), copie agora: ele só aparece nesta resposta.',
    )
    console.log(`  ${created.secret}`)
  }
}

console.log(`\nModo: ${mode}. Secrets para as Edge Functions:`)
console.log(
  `  npx supabase secrets set ${Object.entries(priceIds)
    .map(([k, v]) => `${k}=${v}`)
    .join(' ')} STRIPE_PORTAL_CONFIGURATION=${portal.id} APP_URL=${appUrl}`,
)
