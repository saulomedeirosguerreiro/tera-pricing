import { describe, expect, it } from 'vitest'
import { freightAmount, freightMode, modelingTotal, quoteTotal } from './totals'

const noModeling = { on: false, mode: 'hours' as const, hours: 0, rate: null, fixed: 0 }

describe('quoteTotal', () => {
  it('reproduces the golden fixture total for "Modelo 5 cm" × 50 un (R$1.705,00)', () => {
    expect(quoteTotal([1705.0], noModeling, 80)).toBeCloseTo(1705.0, 9)
  })

  it('sums multiple items with no modeling', () => {
    expect(quoteTotal([1705.0, 188.9], noModeling, 80)).toBeCloseTo(1893.9, 9)
  })

  it('adds an hourly modeling service using the organization default rate when rate is null', () => {
    const modeling = { on: true, mode: 'hours' as const, hours: 3, rate: null, fixed: 0 }
    expect(modelingTotal(modeling, 80)).toBe(240)
    expect(quoteTotal([1705.0], modeling, 80)).toBeCloseTo(1945.0, 9)
  })

  it('uses a custom rate over the organization default when set', () => {
    const modeling = { on: true, mode: 'hours' as const, hours: 3, rate: 100, fixed: 0 }
    expect(modelingTotal(modeling, 80)).toBe(300)
  })

  it('uses the fixed value, ignoring hours/rate, in fixed mode', () => {
    const modeling = { on: true, mode: 'fixed' as const, hours: 3, rate: 100, fixed: 150 }
    expect(modelingTotal(modeling, 80)).toBe(150)
  })

  it('contributes nothing when modeling is off', () => {
    expect(modelingTotal(noModeling, 80)).toBe(0)
  })
})

describe('mesmo total do banco', () => {
  // Espelha supabase/tests/database/commission_control_test.sql (_quote_total).
  it('modelagem por hora no valor padrão, menos 10%', () => {
    const modeling = { on: true, mode: 'hours' as const, hours: 2, rate: null, fixed: 0 }
    expect(quoteTotal([250], modeling, 80, { kind: 'percent', value: 10 })).toBe(369)
  })
  it('desconto em R$ limitado ao subtotal', () => {
    const modeling = { on: true, mode: 'fixed' as const, hours: 0, rate: null, fixed: 90 }
    expect(quoteTotal([250], modeling, 80, { kind: 'amount', value: 500 })).toBe(0)
  })
})

describe('frete', () => {
  // Espelha supabase/tests/database/quote_freight_test.sql: 1000 − 10% + 80 de frete.
  it('frete cobrado soma depois do desconto: o percentual não incide sobre ele', () => {
    expect(quoteTotal([1000], noModeling, 80, { kind: 'percent', value: 10 }, 80)).toBe(980)
  })
  it('sem frete informado o total é o de sempre (base da comissão e da margem)', () => {
    expect(quoteTotal([1000], noModeling, 80, { kind: 'percent', value: 10 })).toBe(900)
  })
  it('só o frete cobrado tem valor; grátis e a combinar valem zero', () => {
    expect(freightAmount({ freight_mode: 'charged', freight_value: 80 })).toBe(80)
    expect(freightAmount({ freight_mode: 'free', freight_value: null })).toBe(0)
    expect(freightAmount({ freight_mode: 'tbd', freight_value: null })).toBe(0)
    expect(freightAmount({ freight_mode: 'charged', freight_value: null })).toBe(0)
  })
  it('modo desconhecido ou ausente é tratado como a combinar', () => {
    expect(freightMode('free')).toBe('free')
    expect(freightMode('charged')).toBe('charged')
    expect(freightMode('pickup')).toBe('tbd')
    expect(freightMode(undefined)).toBe('tbd')
  })
})
