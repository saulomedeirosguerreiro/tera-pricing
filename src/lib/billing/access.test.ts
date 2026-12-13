import { describe, expect, it } from 'vitest'
import { EXEMPT_BILLING } from '../../test/billing'
import { billingAccess, billingDate, planAmount } from './access'

const NOW = new Date('2026-12-09T15:00:00Z')
const org = (over: Partial<typeof EXEMPT_BILLING> | Record<string, unknown>) => ({
  ...EXEMPT_BILLING,
  billing_exempt: false,
  ...over,
})

describe('billingAccess (espelho de org_has_access)', () => {
  it('isenta: liberada e sem banner', () => {
    expect(
      billingAccess({ ...EXEMPT_BILLING, subscription_status: 'canceled' }, NOW),
    ).toMatchObject({
      allowed: true,
      exempt: true,
      banner: null,
    })
  })

  it.each(['none', 'canceled', 'unpaid', 'incomplete'])('%s: bloqueada', (status) => {
    expect(billingAccess(org({ subscription_status: status }), NOW).allowed).toBe(false)
  })

  it('teste grátis: liberada, banner e dias restantes', () => {
    const a = billingAccess(
      org({ subscription_status: 'trialing', trial_ends_at: '2026-12-12T15:00:00Z' }),
      NOW,
    )
    expect(a).toMatchObject({ allowed: true, banner: 'trial', trialDaysLeft: 3 })
  })

  it('teste cancelado no meio: o acesso vai até o fim do teste', () => {
    expect(
      billingAccess(
        org({
          subscription_status: 'trialing',
          trial_ends_at: '2026-12-12T15:00:00Z',
          cancel_at_period_end: true,
        }),
        NOW,
      ),
    ).toMatchObject({ allowed: true, banner: 'trial', trialDaysLeft: 3 })
  })

  it('ativa: sem banner; cancelada no fim do período: banner até lá', () => {
    expect(billingAccess(org({ subscription_status: 'active' }), NOW).banner).toBeNull()
    expect(
      billingAccess(org({ subscription_status: 'active', cancel_at_period_end: true }), NOW),
    ).toMatchObject({ allowed: true, banner: 'ending' })
  })

  it('pagamento recusado: 7 dias de carência, depois bloqueia', () => {
    expect(
      billingAccess(
        org({ subscription_status: 'past_due', past_due_since: '2026-12-04T15:00:00Z' }),
        NOW,
      ),
    ).toMatchObject({ allowed: true, banner: 'past_due', graceDaysLeft: 2 })
    expect(
      billingAccess(
        org({ subscription_status: 'past_due', past_due_since: '2026-12-01T15:00:00Z' }),
        NOW,
      ),
    ).toMatchObject({ allowed: false, banner: null })
  })
})

describe('formatação', () => {
  it('data dd/mm/aaaa em São Paulo e valor do plano', () => {
    expect(billingDate('2026-12-17T02:00:00Z')).toBe('16/12/2026')
    expect(billingDate(null)).toBe('')
    expect(planAmount({ plan_amount: 39990, plan_interval: 'year' })).toBe(399.9)
    expect(planAmount({ plan_amount: null, plan_interval: null })).toBe(49.9)
  })
})
