import { describe, expect, it } from 'vitest'
import {
  discountedLineTotal,
  discountedUnit,
  discountLabel,
  documentDiscountAmount,
  giftsValue,
  isGift,
  itemDiscountsValue,
  itemDiscountError,
  toDiscount,
} from './discount'
import { quoteTotal } from './totals'

const noModeling = { on: false, mode: 'hours' as const, hours: 0, rate: null, fixed: 0 }

describe('desconto do item', () => {
  it('percentual e em reais sobre o preço da unidade', () => {
    expect(discountedUnit(12, { kind: 'percent', value: 5 })).toBeCloseTo(11.4)
    expect(discountedUnit(12, { kind: 'amount', value: 1 })).toBe(11)
    expect(discountedUnit(12, null)).toBe(12)
    expect(discountedUnit(12, { kind: 'amount', value: 20 })).toBe(0)
  })

  it('total da linha igual ao do banco (arredondado a 2 casas)', () => {
    expect(discountedLineTotal(36, 3, { kind: 'amount', value: 1 })).toBe(33)
    expect(discountedLineTotal(36, 3, { kind: 'percent', value: 5 })).toBe(34.2)
    expect(discountedLineTotal(10, 3, { kind: 'percent', value: 33.333 })).toBe(6.67)
  })

  it('valida limites', () => {
    expect(itemDiscountError(12, { kind: 'percent', value: 101 })).toBe('Máximo 100%.')
    expect(itemDiscountError(12, { kind: 'amount', value: 12.5 })).toMatch(/passa do preço/)
    expect(itemDiscountError(12, { kind: 'amount', value: 12 })).toBeNull()
    expect(itemDiscountError(12, { kind: 'percent', value: 100 })).toBeNull()
  })
})

describe('desconto do documento', () => {
  it('percentual do subtotal e valor limitado ao subtotal', () => {
    expect(documentDiscountAmount(302.4, { kind: 'percent', value: 10 })).toBe(30.24)
    expect(documentDiscountAmount(100, { kind: 'amount', value: 20 })).toBe(20)
    expect(documentDiscountAmount(100, { kind: 'amount', value: 500 })).toBe(100)
    expect(documentDiscountAmount(100, null)).toBe(0)
  })

  it('quoteTotal aplica sobre itens + modelagem, depois do desconto dos itens', () => {
    const modeling = { on: true, mode: 'fixed' as const, hours: 0, rate: null, fixed: 80 }
    // itens já descontados: 33 + 189.4
    expect(quoteTotal([33, 189.4], modeling, 50, { kind: 'percent', value: 10 })).toBeCloseTo(
      272.16,
    )
    expect(quoteTotal([50], noModeling, 50, { kind: 'amount', value: 80 })).toBe(0)
    expect(quoteTotal([50], noModeling, 50)).toBe(50)
  })
})

describe('brinde', () => {
  const line = (kind: string | null, value: number | null, list: number) => ({
    discount_kind: kind,
    discount_value: value,
    list_total_snapshot: list,
  })

  it('só é brinde com desconto de 100%', () => {
    expect(isGift(line('percent', 100, 50))).toBe(true)
    expect(isGift(line('percent', 99, 50))).toBe(false)
    expect(isGift(line('amount', 100, 50))).toBe(false)
    expect(isGift(line(null, null, 50))).toBe(false)
  })

  it('desconto nos itens soma o que saiu do valor de lista, sem contar brinde', () => {
    const withTotal = (kind: string | null, value: number | null, list: number, total: number) => ({
      ...line(kind, value, list),
      total_snapshot: total,
    })
    expect(
      itemDiscountsValue([
        withTotal('percent', 100, 2500, 0),
        withTotal('percent', 10, 300, 270),
        withTotal('amount', 1, 80, 70),
        withTotal(null, null, 80, 80),
      ]),
    ).toBe(40)
    expect(itemDiscountsValue([])).toBe(0)
  })

  it('soma o valor cheio só dos brindes', () => {
    const items = [line('percent', 100, 2500), line('percent', 10, 300), line(null, null, 80)]
    expect(giftsValue(items)).toBe(2500)
    expect(giftsValue([])).toBe(0)
  })
})

describe('toDiscount e rótulo', () => {
  it('lê o par do banco', () => {
    expect(toDiscount('percent', 5)).toEqual({ kind: 'percent', value: 5 })
    expect(toDiscount(null, null)).toBeNull()
    expect(toDiscount('percent', 0)).toBeNull()
    expect(toDiscount('bogus', 5)).toBeNull()
  })

  it('formata', () => {
    expect(discountLabel({ kind: 'percent', value: 5 })).toBe('5%')
    expect(discountLabel({ kind: 'percent', value: 7.5 })).toBe('7,5%')
    expect(discountLabel({ kind: 'amount', value: 1 })).toMatch(/R\$\s1,00/)
  })
})
