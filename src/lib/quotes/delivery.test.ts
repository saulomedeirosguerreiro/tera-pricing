import { describe, expect, it } from 'vitest'
import { deliveryDetails, deliveryTermsForFreight, deliveryText } from './delivery'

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

const DEFAULT = 'Retirada ou frete a combinar'

describe('deliveryTermsForFreight', () => {
  it('frete grátis ou com valor limpa o texto padrão que fala de frete a combinar', () => {
    expect(deliveryTermsForFreight(DEFAULT, 'free', DEFAULT)).toBe('')
    expect(deliveryTermsForFreight(DEFAULT, 'charged', DEFAULT)).toBe('')
  })
  it('texto escrito à mão nunca é apagado', () => {
    expect(deliveryTermsForFreight('Transportadora para Fortaleza', 'free', DEFAULT)).toBe(
      'Transportadora para Fortaleza',
    )
  })
  it('padrão que não fala de frete continua valendo', () => {
    expect(deliveryTermsForFreight('Retirada na loja', 'free', 'Retirada na loja')).toBe(
      'Retirada na loja',
    )
  })
  it('voltar para a combinar com o campo vazio traz o padrão de volta', () => {
    expect(deliveryTermsForFreight('', 'tbd', DEFAULT)).toBe(DEFAULT)
    expect(deliveryTermsForFreight('Retirada na loja', 'tbd', DEFAULT)).toBe('Retirada na loja')
  })
})

describe('deliveryDetails', () => {
  it('a combinar mostra o texto de entrega como está', () => {
    expect(deliveryDetails(DEFAULT, 'tbd', DEFAULT)).toBe(DEFAULT)
  })
  it('com frete definido, o padrão de frete a combinar não aparece no documento', () => {
    expect(deliveryDetails(DEFAULT, 'free', DEFAULT)).toBe('')
    expect(deliveryDetails(DEFAULT, 'charged', DEFAULT)).toBe('')
    expect(deliveryDetails('Entrega em mãos', 'free', DEFAULT)).toBe('Entrega em mãos')
  })
})
