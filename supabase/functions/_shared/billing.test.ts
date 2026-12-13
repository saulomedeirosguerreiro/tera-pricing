import { beforeEach, describe, expect, it } from 'vitest'
import {
  type BillingDeps,
  brl,
  cancelFlowBlock,
  checkoutParams,
  checkoutSubmitMessage,
  dateBR,
  type Email,
  handleEvent,
  invoiceSubscriptionId,
  type OrgInfo,
  paymentFailedEmail,
  renewalReminderEmail,
  secondReminderWindow,
  type StripeEvent,
  type StripeSubscription,
  subscriptionMirror,
  type SubscriptionMirror,
  trialDaysLeft,
  trialEndingEmail,
} from './billing'

const ORG = 'd5d5d5d5-d5d5-d5d5-d5d5-d5d5d5d50001'
const NOW = new Date('2026-12-09T15:00:00Z')
const sec = (iso: string) => Math.floor(new Date(iso).getTime() / 1000)

function subscription(over: Partial<StripeSubscription> = {}): StripeSubscription {
  return {
    id: 'sub_1',
    customer: 'cus_1',
    status: 'trialing',
    cancel_at_period_end: false,
    trial_end: sec('2026-12-16T15:00:00Z'),
    metadata: { organization_id: ORG },
    default_payment_method: { card: { brand: 'visa', last4: '4242' } },
    items: {
      data: [
        {
          current_period_end: sec('2026-12-16T15:00:00Z'),
          price: { unit_amount: 4990, recurring: { interval: 'month' } },
        },
      ],
    },
    ...over,
  }
}

describe('cancelamento pelo portal', () => {
  it('o espelho enxerga o fim agendado em cancel_at, não só na flag antiga', () => {
    expect(subscriptionMirror(subscription()).cancelAtPeriodEnd).toBe(false)
    expect(
      subscriptionMirror(subscription({ cancel_at: sec('2026-12-16T15:00:00Z') }))
        .cancelAtPeriodEnd,
    ).toBe(true)
    expect(subscriptionMirror(subscription({ cancel_at_period_end: true })).cancelAtPeriodEnd).toBe(
      true,
    )
  })

  it('assinatura em andamento: o fluxo pode abrir', () => {
    expect(cancelFlowBlock(subscription())).toBeNull()
    expect(cancelFlowBlock(subscription({ status: 'active' }))).toBeNull()
  })

  it('cancelamento já agendado: diz até quando vale o acesso', () => {
    expect(cancelFlowBlock(subscription({ cancel_at_period_end: true }))?.message).toBe(
      'O cancelamento já está agendado e não haverá nova cobrança. O acesso vai até 16/12/2026.',
    )
    // Como o Stripe manda desde a API 2026-11-18: cancel_at preenchido e a flag antiga falsa.
    expect(
      cancelFlowBlock(subscription({ cancel_at: sec('2026-12-16T15:00:00Z') }))?.message,
    ).toBe('O cancelamento já está agendado e não haverá nova cobrança. O acesso vai até 16/12/2026.')
    // Fora do teste, a data é a do fim do período pago.
    expect(
      cancelFlowBlock(
        subscription({ status: 'active', cancel_at_period_end: true, trial_end: null }),
      )?.message,
    ).toBe('O cancelamento já está agendado e não haverá nova cobrança. O acesso vai até 16/12/2026.')
  })

  it('assinatura encerrada: não há o que cancelar', () => {
    expect(cancelFlowBlock(subscription({ status: 'canceled' }))?.message).toBe(
      'Esta assinatura já foi cancelada. Atualizamos a situação aqui.',
    )
    expect(cancelFlowBlock(subscription({ status: 'incomplete_expired' }))?.message).toMatch(
      /já foi cancelada/,
    )
  })
})

describe('formatação', () => {
  it('BRL e data dd/mm/aaaa no fuso de São Paulo', () => {
    expect(brl(4990).replace(/\s/g, ' ')).toBe('R$ 49,90')
    expect(brl(39990).replace(/\s/g, ' ')).toBe('R$ 399,90')
    expect(dateBR(new Date('2026-12-17T02:00:00Z'))).toBe('16/12/2026')
  })

  it('dias restantes do teste', () => {
    expect(trialDaysLeft(new Date('2026-12-16T15:00:00Z'), NOW)).toBe(7)
    expect(trialDaysLeft(new Date('2026-12-09T16:00:00Z'), NOW)).toBe(1)
    expect(trialDaysLeft(new Date('2026-12-01T00:00:00Z'), NOW)).toBe(0)
    expect(trialDaysLeft(null, NOW)).toBeNull()
  })
})

describe('Checkout', () => {
  const base = {
    organizationId: ORG,
    customerId: 'cus_1',
    priceId: 'price_m',
    appUrl: 'https://pricing.terahubs.com.br/',
    now: NOW,
  }

  it('com teste: só cartão, 7 dias, texto com data e valor', () => {
    const p = checkoutParams({ ...base, interval: 'month', trial: true })
    expect(p.mode).toBe('subscription')
    expect(p.allowed_payment_method_types).toEqual(['card'])
    expect(p.payment_method_collection).toBe('always')
    expect(p.subscription_data).toEqual({
      metadata: { organization_id: ORG },
      trial_period_days: 7,
    })
    expect(p.client_reference_id).toBe(ORG)
    expect(p.locale).toBe('pt-BR')
    expect(p.success_url).toBe('https://pricing.terahubs.com.br/billing?checkout=ok')
    expect(p.cancel_url).toBe('https://pricing.terahubs.com.br/billing')
    expect(p.custom_text.submit.message.replace(/\s/g, ' ')).toBe(
      'Hoje você paga R$ 0,00. Em 16/12/2026 será cobrado R$ 49,90 (mensal) neste cartão. Cancele antes disso, sem custo.',
    )
  })

  it('sem teste (já usou): cobrança imediata, sem trial_period_days', () => {
    const p = checkoutParams({ ...base, interval: 'year', trial: false })
    expect(p.subscription_data).toEqual({ metadata: { organization_id: ORG } })
    expect(checkoutSubmitMessage('year', false, NOW).replace(/\s/g, ' ')).toContain(
      'Hoje será cobrado R$ 399,90 (anual)',
    )
  })
})

describe('mapeamento da assinatura', () => {
  it('lê período do item, cartão expandido e org do metadata', () => {
    const m = subscriptionMirror(subscription())
    expect(m).toEqual({
      organizationId: ORG,
      customerId: 'cus_1',
      subscriptionId: 'sub_1',
      status: 'trialing',
      interval: 'month',
      amount: 4990,
      trialEndsAt: '2026-12-16T15:00:00.000Z',
      currentPeriodEnd: '2026-12-16T15:00:00.000Z',
      cancelAtPeriodEnd: false,
      cardBrand: 'visa',
      cardLast4: '4242',
    } satisfies SubscriptionMirror)
  })

  it('cartão não expandido e customer como objeto', () => {
    const m = subscriptionMirror(
      subscription({ default_payment_method: 'pm_1', customer: { id: 'cus_9' }, trial_end: null }),
    )
    expect(m.cardLast4).toBeNull()
    expect(m.customerId).toBe('cus_9')
    expect(m.trialEndsAt).toBeNull()
  })

  it('id da assinatura dentro da fatura (parent.subscription_details)', () => {
    expect(
      invoiceSubscriptionId({
        id: 'in_1',
        customer: 'cus_1',
        amount_paid: 0,
        amount_due: 0,
        parent: { subscription_details: { subscription: 'sub_1' } },
      }),
    ).toBe('sub_1')
    expect(invoiceSubscriptionId({ id: 'in_2', customer: null, amount_paid: 0, amount_due: 0 })).toBeNull()
  })
})

// ---------------------------------------------------------------- webhook com dependências falsas

type Fake = BillingDeps & {
  state: {
    processed: Set<string>
    status: string
    customer: string | null
    synced: SubscriptionMirror[]
    pastDue: number
    emails: Array<{ kind: string; key: string; email: Email }>
  }
}

function fakeDeps(sub: StripeSubscription = subscription()): Fake {
  const state: Fake['state'] = {
    processed: new Set(),
    status: 'none',
    customer: null,
    synced: [],
    pastDue: 0,
    emails: [],
  }
  const keys = new Set<string>()
  const org: OrgInfo = {
    id: ORG,
    name: 'Estúdio 3D',
    plan_interval: 'month',
    plan_amount: 4990,
    card_last4: '4242',
  }
  return {
    state,
    appUrl: 'https://pricing.terahubs.com.br',
    now: () => NOW,
    db: {
      beginEvent: async (id) => !state.processed.has(id),
      finishEvent: async (id) => {
        state.processed.add(id)
      },
      orgByCustomer: async (c) => (c === 'cus_1' ? ORG : null),
      setCustomer: async (_o, c) => {
        state.customer = c
      },
      syncSubscription: async (_o, m) => {
        const previous = state.status
        state.status = m.status
        state.synced.push(m)
        return previous
      },
      markPastDue: async () => {
        state.pastDue++
        state.status = 'past_due'
      },
      org: async () => org,
      enqueueEmail: async (_o, kind, key, email) => {
        if (keys.has(key)) return false
        keys.add(key)
        state.emails.push({ kind, key, email })
        return true
      },
    },
    stripe: { retrieveSubscription: async () => sub },
  }
}

const event = (id: string, type: string, object: Record<string, unknown>): StripeEvent => ({
  id,
  type,
  data: { object },
})

describe('handleEvent', () => {
  let deps: Fake
  beforeEach(() => {
    deps = fakeDeps()
  })

  it('checkout concluído: liga o customer, espelha o teste e manda boas-vindas', async () => {
    const e = event('evt_1', 'checkout.session.completed', {
      mode: 'subscription',
      client_reference_id: ORG,
      customer: 'cus_1',
      subscription: 'sub_1',
    })
    expect(await handleEvent(e, deps)).toBe('handled')
    expect(deps.state.customer).toBe('cus_1')
    expect(deps.state.status).toBe('trialing')
    expect(deps.state.emails.map((m) => m.kind)).toEqual(['welcome'])
    expect(deps.state.emails[0].email.text).toContain('16/12/2026')
  })

  it('reentrega do mesmo evento não faz nada', async () => {
    const e = event('evt_1', 'checkout.session.completed', {
      mode: 'subscription',
      client_reference_id: ORG,
      customer: 'cus_1',
      subscription: 'sub_1',
    })
    await handleEvent(e, deps)
    expect(await handleEvent(e, deps)).toBe('duplicate')
    expect(deps.state.synced).toHaveLength(1)
    expect(deps.state.emails).toHaveLength(1)
  })

  it('subscription.created depois do checkout não repete as boas-vindas', async () => {
    await handleEvent(
      event('evt_1', 'checkout.session.completed', {
        mode: 'subscription',
        client_reference_id: ORG,
        customer: 'cus_1',
        subscription: 'sub_1',
      }),
      deps,
    )
    await handleEvent(event('evt_2', 'customer.subscription.created', { id: 'sub_1' }), deps)
    expect(deps.state.emails).toHaveLength(1)
  })

  it('eventos não tratados são ignorados sem registrar', async () => {
    expect(await handleEvent(event('evt_x', 'charge.refunded', {}), deps)).toBe('ignored')
    expect(deps.state.processed.size).toBe(0)
  })

  it('subscription.deleted marca cancelada', async () => {
    await handleEvent(
      event('evt_3', 'customer.subscription.deleted', {
        ...subscription({ status: 'canceled' }),
      }),
      deps,
    )
    expect(deps.state.status).toBe('canceled')
  })

  it('subscription.updated com cancelamento no fim do período', async () => {
    deps = fakeDeps(subscription({ status: 'active', cancel_at_period_end: true, trial_end: null }))
    await handleEvent(event('evt_4', 'customer.subscription.updated', { id: 'sub_1' }), deps)
    expect(deps.state.synced[0].cancelAtPeriodEnd).toBe(true)
    expect(deps.state.emails).toHaveLength(0)
  })

  it('trial_will_end: aviso do dia 4 com data e valor', async () => {
    deps.state.status = 'trialing'
    await handleEvent(event('evt_5', 'customer.subscription.trial_will_end', { id: 'sub_1' }), deps)
    expect(deps.state.emails.map((m) => m.kind)).toEqual(['trial_ending'])
    const text = deps.state.emails[0].email.text.replace(/\s/g, ' ')
    expect(text).toContain('Em 16/12/2026 será cobrado R$ 49,90 no cartão final 4242')
  })

  it('trial_will_end de quem já cancelou: sem aviso', async () => {
    deps = fakeDeps(subscription({ cancel_at_period_end: true }))
    deps.state.status = 'trialing'
    await handleEvent(event('evt_6', 'customer.subscription.trial_will_end', { id: 'sub_1' }), deps)
    expect(deps.state.emails).toHaveLength(0)
  })

  it('invoice.paid: sincroniza e confirma o pagamento (fatura de R$ 0 do teste não)', async () => {
    deps = fakeDeps(subscription({ status: 'active', trial_end: null }))
    deps.state.status = 'active'
    const parent = { subscription_details: { subscription: 'sub_1' } }
    await handleEvent(
      event('evt_7', 'invoice.paid', { id: 'in_0', customer: 'cus_1', amount_paid: 0, amount_due: 0, parent }),
      deps,
    )
    expect(deps.state.emails).toHaveLength(0)
    await handleEvent(
      event('evt_8', 'invoice.paid', {
        id: 'in_1',
        customer: 'cus_1',
        amount_paid: 4990,
        amount_due: 4990,
        parent,
      }),
      deps,
    )
    expect(deps.state.emails.map((m) => m.kind)).toEqual(['payment_paid'])
  })

  it('invoice.payment_failed: inicia a carência e avisa', async () => {
    deps = fakeDeps(subscription({ status: 'past_due', trial_end: null }))
    deps.state.status = 'active'
    await handleEvent(
      event('evt_9', 'invoice.payment_failed', {
        id: 'in_2',
        customer: 'cus_1',
        amount_paid: 0,
        amount_due: 4990,
        parent: { subscription_details: { subscription: 'sub_1' } },
      }),
      deps,
    )
    expect(deps.state.pastDue).toBe(1)
    expect(deps.state.emails.map((m) => m.kind)).toEqual(['payment_failed'])
  })

  it('invoice.upcoming: lembrete só para o anual', async () => {
    const yearly = subscription({
      status: 'active',
      trial_end: null,
      items: {
        data: [
          {
            current_period_end: sec('2027-01-08T15:00:00Z'),
            price: { unit_amount: 39990, recurring: { interval: 'year' } },
          },
        ],
      },
    })
    const upcoming = {
      id: 'upcoming',
      customer: 'cus_1',
      amount_paid: 0,
      amount_due: 39990,
      parent: { subscription_details: { subscription: 'sub_1' } },
    }
    deps = fakeDeps(yearly)
    await handleEvent(event('evt_10', 'invoice.upcoming', upcoming), deps)
    expect(deps.state.emails.map((m) => m.kind)).toEqual(['renewal_reminder'])
    expect(deps.state.emails[0].email.text.replace(/\s/g, ' ')).toContain('R$ 399,90')

    deps = fakeDeps(subscription({ status: 'active', trial_end: null }))
    await handleEvent(event('evt_11', 'invoice.upcoming', upcoming), deps)
    expect(deps.state.emails).toHaveLength(0)
  })

  it('um erro não marca o evento como processado (o Stripe reenvia)', async () => {
    deps.stripe.retrieveSubscription = async () => {
      throw new Error('boom')
    }
    await expect(
      handleEvent(event('evt_12', 'customer.subscription.updated', { id: 'sub_1' }), deps),
    ).rejects.toThrow()
    expect(deps.state.processed.has('evt_12')).toBe(false)
  })
})

describe('e-mails', () => {
  const org: OrgInfo = {
    id: ORG,
    name: 'Estúdio <3D>',
    plan_interval: 'year',
    plan_amount: 39990,
    card_last4: '4242',
  }

  it('escapam o nome da empresa e têm link para a assinatura', () => {
    const m = paymentFailedEmail(org, 39990, 'https://pricing.terahubs.com.br')
    expect(m.html).toContain('Estúdio &lt;3D&gt;')
    expect(m.html).toContain('https://pricing.terahubs.com.br/settings?tab=billing')
    expect(m.text).toContain('Atualizar cartão: https://pricing.terahubs.com.br/settings?tab=billing')
  })

  it('segundo aviso do anual destaca o valor total', () => {
    const m = trialEndingEmail(org, new Date('2026-12-10T15:00:00Z'), 'https://x', true)
    expect(m.subject).toBe('Amanhã termina seu teste grátis do Tera')
    expect(m.text.replace(/\s/g, ' ')).toContain('R$ 399,90 no cartão final 4242, de uma vez, pelo plano anual')
  })

  it('renovação anual com data', () => {
    const m = renewalReminderEmail(org, new Date('2027-01-08T15:00:00Z'), 39990, 'https://x')
    expect(m.subject).toBe('Sua assinatura anual do Tera renova em 08/01/2027')
  })

  it('janela do segundo aviso: 24 a 48 h à frente', () => {
    const w = secondReminderWindow(NOW)
    expect(w.from.toISOString()).toBe('2026-12-10T15:00:00.000Z')
    expect(w.to.toISOString()).toBe('2026-12-11T15:00:00.000Z')
  })
})
