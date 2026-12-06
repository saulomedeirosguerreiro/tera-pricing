import { describe, expect, it } from 'vitest'
import {
  addCustomPaymentMethod,
  paymentMethodIconKind,
  paymentMethodLabel,
  removePaymentMethod,
  togglePaymentMethod,
} from './paymentMethods'

describe('paymentMethodLabel', () => {
  it('traduz chaves conhecidas', () => {
    expect(paymentMethodLabel('pix')).toBe('Pix')
    expect(paymentMethodLabel('bank_transfer')).toBe('Transferência')
  })
  it('devolve o texto customizado sem alteração', () => {
    expect(paymentMethodLabel('Permuta')).toBe('Permuta')
  })
})

describe('paymentMethodIconKind', () => {
  it('mapeia crédito e débito pro mesmo ícone de cartão', () => {
    expect(paymentMethodIconKind('credit_card')).toBe('card')
    expect(paymentMethodIconKind('debit_card')).toBe('card')
  })
  it('qualquer texto fora dos presets vira "custom"', () => {
    expect(paymentMethodIconKind('Permuta')).toBe('custom')
  })
})

describe('togglePaymentMethod', () => {
  it('adiciona quando ausente, remove quando presente', () => {
    expect(togglePaymentMethod(['pix'], 'boleto')).toEqual(['pix', 'boleto'])
    expect(togglePaymentMethod(['pix', 'boleto'], 'pix')).toEqual(['boleto'])
  })
})

describe('addCustomPaymentMethod', () => {
  it('adiciona um rótulo novo, já com trim', () => {
    expect(addCustomPaymentMethod(['pix'], '  Permuta  ')).toEqual(['pix', 'Permuta'])
  })
  it('recusa vazio ou duplicado', () => {
    expect(addCustomPaymentMethod(['pix'], '   ')).toBeNull()
    expect(addCustomPaymentMethod(['pix', 'Permuta'], 'Permuta')).toBeNull()
  })
})

describe('removePaymentMethod', () => {
  it('remove só o valor pedido', () => {
    expect(removePaymentMethod(['pix', 'Permuta', 'boleto'], 'Permuta')).toEqual(['pix', 'boleto'])
  })
})
