import { describe, expect, it } from 'vitest'
import { deliveryText } from './delivery'

describe('deliveryText', () => {
  it('sem arte', () => {
    expect(deliveryText(7, false)).toBe(
      'Prazo de entrega: 7 dias úteis após a confirmação do pagamento.',
    )
  })

  it('com arte', () => {
    expect(deliveryText(10, true)).toBe(
      'Prazo de entrega: 10 dias úteis após a aprovação da arte e a confirmação do pagamento. O tempo de criação e aprovação da arte não está incluído neste prazo.',
    )
  })

  it('usa o singular para 1', () => {
    expect(deliveryText(1, false)).toBe(
      'Prazo de entrega: 1 dia útil após a confirmação do pagamento.',
    )
    expect(deliveryText(1, true)).toMatch(/^Prazo de entrega: 1 dia útil após a aprovação/)
  })

  it('sem prazo não mostra nada', () => {
    expect(deliveryText(null, true)).toBeNull()
    expect(deliveryText(undefined, false)).toBeNull()
    expect(deliveryText(0, false)).toBeNull()
    expect(deliveryText(2.5, false)).toBeNull()
  })
})
