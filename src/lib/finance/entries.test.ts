import { describe, expect, it } from 'vitest'
import {
  dueLabel,
  entrySituation,
  entryTotals,
  salePaymentSituation,
  salePlanAlert,
  saleUnplannedAmount,
  transactionOrigin,
  transactionTotals,
} from './entries'

const today = '2026-12-09'
const entry = (over: Partial<Parameters<typeof entrySituation>[0]> = {}) => ({
  direction: 'receivable',
  amount: 840,
  paid_amount: 0,
  due_date: '2026-12-16',
  status: 'open',
  ...over,
})

describe('entrySituation', () => {
  it('deriva a situação do que foi pago e do vencimento', () => {
    expect(entrySituation(entry(), today)).toBe('pending')
    expect(entrySituation(entry({ paid_amount: 300 }), today)).toBe('partial')
    expect(entrySituation(entry({ paid_amount: 840 }), today)).toBe('paid')
    expect(entrySituation(entry({ due_date: '2026-12-01' }), today)).toBe('overdue')
    expect(entrySituation(entry({ due_date: '2026-12-01', paid_amount: 840 }), today)).toBe('paid')
    expect(entrySituation(entry({ status: 'cancelled' }), today)).toBe('cancelled')
  })
  it('vence hoje ainda não é vencida', () => {
    expect(entrySituation(entry({ due_date: today }), today)).toBe('pending')
  })
})

describe('dueLabel', () => {
  it('conta os dias até o vencimento', () => {
    expect(dueLabel('2026-12-16', today)).toBe('em 7 dias')
    expect(dueLabel(today, today)).toBe('vence hoje')
    expect(dueLabel('2026-12-06', today)).toBe('há 3 dias')
  })
})

describe('entryTotals', () => {
  it('separa a pagar, a receber, pago e recebido, e ignora canceladas', () => {
    const totals = entryTotals(
      [
        entry({ paid_amount: 840, due_date: '2026-12-07' }),
        entry({ paid_amount: 300 }),
        entry({ direction: 'payable', amount: 168, due_date: today }),
        entry({ direction: 'payable', amount: 50, due_date: '2026-12-01' }),
        entry({ status: 'cancelled', amount: 999 }),
      ],
      today,
    )
    expect(totals).toEqual({
      payableOpen: 218,
      receivableOpen: 540,
      paid: 0,
      received: 1140,
      dueToday: 1,
      overdue: 1,
    })
  })
})

describe('movimentações', () => {
  const tx = (direction: string, amount: number, extra = {}) => ({
    direction,
    amount,
    entry_id: null,
    transfer_id: null,
    ...extra,
  })
  it('identifica a origem', () => {
    expect(transactionOrigin(tx('in', 1))).toBe('manual')
    expect(transactionOrigin(tx('in', 1, { entry_id: 'e' }))).toBe('received')
    expect(transactionOrigin(tx('out', 1, { entry_id: 'e' }))).toBe('paid')
    expect(transactionOrigin(tx('out', 1, { transfer_id: 't' }))).toBe('transfer')
  })
  it('transferências não contam no total da empresa', () => {
    const list = [tx('in', 1680), tx('out', 168), tx('out', 500, { transfer_id: 't' })]
    expect(transactionTotals(list)).toEqual({ inflow: 1680, outflow: 168, balance: 1512 })
    expect(transactionTotals(list, true).outflow).toBe(668)
  })
})

describe('venda', () => {
  const sale = (received: number, open: number, status = 'active') => ({
    total_amount: 1680,
    received_amount: received,
    receivable_open_amount: open,
    status,
  })
  const format = (value: number) => `R$ ${value}`
  it('situação do pagamento', () => {
    expect(salePaymentSituation(sale(0, 0))).toBe('unpaid')
    expect(salePaymentSituation(sale(840, 840))).toBe('partial')
    expect(salePaymentSituation(sale(1680, 0))).toBe('paid')
  })
  it('avisa o que está sem previsão ou passou do total', () => {
    expect(saleUnplannedAmount(sale(840, 0))).toBe(840)
    expect(salePlanAlert(sale(840, 840), format)).toBeNull()
    expect(salePlanAlert(sale(840, 0), format)).toContain('sem previsão')
    expect(salePlanAlert(sale(840, 1000), format)).toContain('passam do total')
    expect(salePlanAlert(sale(840, 0, 'cancelled'), format)).toContain('estorno')
  })
})
