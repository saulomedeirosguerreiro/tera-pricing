import { describe, expect, it } from 'vitest'
import { addItemSchema, newCustomerNameSchema, quoteFormSchema } from './quotes'

const validQuote = {
  doc_type: 'quote' as const,
  client_contact: '',
  validity_days: 15,
  payment_terms: '50% na confirmação do pedido e 50% na entrega',
  delivery_terms: 'Retirada ou frete a combinar',
  notes: '',
  show_images: true,
  modeling_on: false,
  modeling_mode: 'hours' as const,
  modeling_hours: 0,
  modeling_rate: null,
  modeling_fixed: 0,
  modeling_days: 0,
  modeling_desc: '',
  payment_methods: ['pix', 'boleto', 'bank_transfer'],
  discount_kind: null,
  discount_value: null,
  seller_id: null,
  delivery_days: null,
  has_artwork: false,
  freight_mode: 'tbd' as const,
  freight_value: null,
  commission_rate: null,
}

describe('quoteFormSchema', () => {
  it('vendedor é opcional; com vendedor a comissão vai de 5% a 10%', () => {
    expect(quoteFormSchema.safeParse(validQuote).success).toBe(true)
    const withSeller = { ...validQuote, seller_id: 's1' }
    for (const rate of [5, 7, 10]) {
      expect(quoteFormSchema.safeParse({ ...withSeller, commission_rate: rate }).success).toBe(true)
    }
    for (const rate of [4.9, 10.1, null]) {
      expect(quoteFormSchema.safeParse({ ...withSeller, commission_rate: rate }).success).toBe(
        false,
      )
    }
  })

  it('prazo de entrega: inteiro positivo ou vazio', () => {
    for (const days of [1, 7, 15]) {
      expect(quoteFormSchema.safeParse({ ...validQuote, delivery_days: days }).success).toBe(true)
    }
    for (const days of [7.5, 0, -1, NaN]) {
      expect(quoteFormSchema.safeParse({ ...validQuote, delivery_days: days }).success).toBe(false)
    }
    expect(
      quoteFormSchema.safeParse({ ...validQuote, delivery_days: null, has_artwork: true }).success,
    ).toBe(true)
  })

  it('desconto do documento: percentual até 100%; sem valor = sem desconto', () => {
    const ok = { ...validQuote, discount_kind: 'percent' as const, discount_value: 10 }
    expect(quoteFormSchema.safeParse(ok).success).toBe(true)
    expect(quoteFormSchema.safeParse({ ...ok, discount_value: 101 }).success).toBe(false)
    expect(quoteFormSchema.safeParse({ ...ok, discount_value: null }).success).toBe(true)
    expect(
      quoteFormSchema.safeParse({ ...ok, discount_kind: 'amount' as const, discount_value: 500 })
        .success,
    ).toBe(true)
  })

  it('frete com valor exige um valor maior que zero; grátis e a combinar não', () => {
    const parse = (extra: object) => quoteFormSchema.safeParse({ ...validQuote, ...extra })
    expect(parse({ freight_mode: 'free' }).success).toBe(true)
    expect(parse({ freight_mode: 'charged', freight_value: 80 }).success).toBe(true)
    expect(parse({ freight_mode: 'charged', freight_value: null }).success).toBe(false)
    expect(parse({ freight_mode: 'charged', freight_value: 0 }).success).toBe(false)
    expect(parse({ freight_mode: 'pickup' }).success).toBe(false)
  })

  it('accepts a valid quote header', () => {
    expect(quoteFormSchema.safeParse(validQuote).success).toBe(true)
  })

  it('rejects a negative validity', () => {
    const result = quoteFormSchema.safeParse({ ...validQuote, validity_days: -1 })
    expect(result.success).toBe(false)
  })

  it('rejects a zero modeling rate (must be null or positive, never a 0-as-null sentinel)', () => {
    const result = quoteFormSchema.safeParse({ ...validQuote, modeling_rate: 0 })
    expect(result.success).toBe(false)
  })

  it('accepts a null modeling rate (uses the organization default)', () => {
    expect(quoteFormSchema.safeParse({ ...validQuote, modeling_rate: null }).success).toBe(true)
  })

  it('accepts an empty payment_methods array (none selected)', () => {
    expect(quoteFormSchema.safeParse({ ...validQuote, payment_methods: [] }).success).toBe(true)
  })

  it('rejects a blank entry in payment_methods', () => {
    const result = quoteFormSchema.safeParse({ ...validQuote, payment_methods: ['pix', '  '] })
    expect(result.success).toBe(false)
  })

  it('rejects more than 10 payment methods', () => {
    const result = quoteFormSchema.safeParse({
      ...validQuote,
      payment_methods: Array.from({ length: 11 }, (_, i) => `metodo-${i}`),
    })
    expect(result.success).toBe(false)
  })
})

describe('addItemSchema', () => {
  it('requires a product and a positive quantity', () => {
    expect(addItemSchema.safeParse({ product_id: 'p1', quantity: 10 }).success).toBe(true)
    expect(addItemSchema.safeParse({ product_id: '', quantity: 10 }).success).toBe(false)
    expect(addItemSchema.safeParse({ product_id: 'p1', quantity: 0 }).success).toBe(false)
  })
})

describe('newCustomerNameSchema', () => {
  it('rejects a blank name', () => {
    expect(newCustomerNameSchema.safeParse('   ').success).toBe(false)
  })
})
