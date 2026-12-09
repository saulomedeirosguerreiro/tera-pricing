import { describe, expect, it } from 'vitest'
import { addDays, addMonths, buildPlan, planTotal, splitAmount } from './installments'

describe('splitAmount', () => {
  it('divide em partes iguais', () => {
    expect(splitAmount(1680, 2)).toEqual([840, 840])
  })
  it('põe os centavos que sobram na última parcela', () => {
    expect(splitAmount(100, 3)).toEqual([33.33, 33.33, 33.34])
    expect(planTotal(splitAmount(100, 3).map((amount) => ({ amount })))).toBe(100)
  })
  it('não divide valor inválido', () => {
    expect(splitAmount(0, 2)).toEqual([])
    expect(splitAmount(10, 0)).toEqual([])
  })
})

describe('datas', () => {
  it('soma dias atravessando o mês e o ano', () => {
    expect(addDays('2026-12-07', 9)).toBe('2026-12-16')
    expect(addDays('2026-12-25', 10)).toBe('2027-01-04')
  })
  it('soma meses mantendo o dia, ou o último dia do mês', () => {
    expect(addMonths('2026-12-10', 1)).toBe('2027-01-10')
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
  })
})

describe('buildPlan', () => {
  it('à vista: uma linha com tudo', () => {
    expect(buildPlan('single', 500, '2026-12-09')).toEqual([{ amount: 500, dueDate: '2026-12-09' }])
  })
  it('entrada + saldo', () => {
    expect(buildPlan('half', 1680, '2026-12-07', { gapDays: 9 })).toEqual([
      { amount: 840, dueDate: '2026-12-07' },
      { amount: 840, dueDate: '2026-12-16' },
    ])
  })
  it('parcelas mensais', () => {
    expect(buildPlan('monthly', 300, '2026-12-10', { count: 3 }).map((r) => r.dueDate)).toEqual([
      '2026-12-10',
      '2027-01-10',
      '2027-02-10',
    ])
  })
})
