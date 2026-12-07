import { describe, expect, it } from 'vitest'
import type { Quote } from '../api/quotes'
import {
  commissionTotals,
  commissionsBySeller,
  formatDay,
  inPeriod,
  paidCommissionAlert,
  periodRange,
} from './commissionReport'

const q = (over: Partial<Quote>) =>
  ({
    id: Math.random().toString(36),
    status: 'accepted',
    seller_id: 's1',
    commission_status: 'pending',
    commission_base: 100,
    commission_amount: 7,
    sold_at: '2026-12-03T15:00:00Z',
    ...over,
  }) as Quote

describe('commissionTotals', () => {
  it('soma vendido, comissão, paga e a pagar; canceladas ficam fora', () => {
    const totals = commissionTotals([
      q({ commission_base: 1000, commission_amount: 70 }),
      q({ commission_status: 'paid', commission_base: 500.1, commission_amount: 35.01 }),
      q({ commission_status: 'cancelled', commission_base: 9999, commission_amount: 999 }),
      q({ commission_status: null }),
    ])
    expect(totals).toEqual({
      sold: 1500.1,
      commission: 105.01,
      paid: 35.01,
      pending: 70,
      count: 2,
      cancelledCount: 1,
    })
  })
})

describe('commissionsBySeller', () => {
  it('agrupa por vendedor, maior "a pagar" primeiro', () => {
    const rows = commissionsBySeller(
      [
        q({ seller_id: 'a', commission_amount: 10 }),
        q({ seller_id: 'b', commission_amount: 50 }),
        q({ seller_id: 'a', commission_amount: 5, commission_status: 'paid' }),
      ],
      (id) => id.toUpperCase(),
    )
    expect(rows.map((r) => [r.name, r.totals.pending, r.totals.paid])).toEqual([
      ['B', 50, 0],
      ['A', 10, 5],
    ])
  })
})

describe('paidCommissionAlert', () => {
  const paid = q({ commission_status: 'paid', commission_amount: 7 })
  it('sem alerta quando nada mudou ou não está paga', () => {
    expect(paidCommissionAlert(paid, 7)).toBeNull()
    expect(paidCommissionAlert(q({}), 99)).toBeNull()
  })
  it('avisa pedido cancelado ou alterado depois do pagamento', () => {
    expect(paidCommissionAlert({ ...paid, status: 'cancelled' }, 7)).toBe(
      'Pedido cancelado após o pagamento.',
    )
    expect(paidCommissionAlert(paid, 8.4)).toMatch(
      /^Pedido alterado após o pagamento: hoje a comissão seria R\$\s8,40\.$/,
    )
  })
})

describe('período', () => {
  const now = new Date(2026, 11, 7)
  it('atalhos de período', () => {
    expect(periodRange('this-month', now)).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(periodRange('last-month', now)).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(periodRange('this-year', now)).toEqual({ from: '2026-01-01', to: '2026-12-31' })
    expect(periodRange('last-month', new Date(2026, 0, 15))).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    })
  })
  it('filtra pela data do aceite (inclusivo)', () => {
    expect(inPeriod(q({ sold_at: '2026-12-03T15:00:00Z' }), '2026-12-01', '2026-12-03')).toBe(true)
    expect(inPeriod(q({ sold_at: '2026-11-20T15:00:00Z' }), '2026-12-01', '2026-12-31')).toBe(false)
    expect(inPeriod(q({ sold_at: null }), '2026-01-01', '2026-12-31')).toBe(false)
  })
  it('formatDay', () => {
    expect(formatDay('2026-12-05')).toBe('05/12/2026')
    expect(formatDay(null)).toBe('—')
  })
})
