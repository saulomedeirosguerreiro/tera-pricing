import { describe, expect, it } from 'vitest'
import { commissionAmount, commissionRateLabel } from './commission'

describe('comissão do vendedor', () => {
  it('é o % sobre o total do documento', () => {
    expect(commissionAmount(258, 7)).toBe(18.06)
    expect(commissionAmount(258, 5)).toBe(12.9)
    expect(commissionAmount(258, 10)).toBe(25.8)
    expect(commissionAmount(115.2, 7.5)).toBe(8.64)
  })

  it('sem vendedor (sem %) ou sem total não há comissão', () => {
    expect(commissionAmount(258, null)).toBe(0)
    expect(commissionAmount(0, 7)).toBe(0)
  })

  it('rótulo', () => {
    expect(commissionRateLabel(7)).toBe('7%')
    expect(commissionRateLabel(7.5)).toBe('7,5%')
  })
})
