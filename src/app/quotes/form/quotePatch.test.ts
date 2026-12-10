import { describe, expect, it } from 'vitest'
import type { Quote } from '../../../lib/api/quotes'
import type { Seller } from '../../../lib/api/sellers'
import type { QuoteFormInput } from '../../../lib/validation/quotes'
import { previewQuote, quoteHeaderPatch } from './quotePatch'

const quote = {
  id: 'q1',
  seller_id: 's1',
  seller_name_snapshot: 'Nome antigo',
  client_name_snapshot: 'Cliente salvo',
  customer_id: 'c1',
  delivery_days: null,
  has_artwork: false,
  sequence_number: 15,
} as unknown as Quote

const values: QuoteFormInput = {
  doc_type: 'quote',
  client_contact: '',
  validity_days: 15,
  payment_terms: '',
  delivery_terms: '',
  notes: '',
  show_images: true,
  modeling_on: false,
  modeling_mode: 'hours',
  modeling_hours: 0,
  modeling_rate: null,
  modeling_fixed: 0,
  modeling_days: 0,
  modeling_desc: '',
  payment_methods: [],
  discount_kind: null,
  discount_value: null,
  delivery_days: null,
  has_artwork: false,
  freight_mode: 'tbd',
  freight_value: null,
  seller_id: 's1',
  commission_rate: 7,
}

const sellers = [{ id: 's2', name: 'Bia' }] as Seller[]
const customer = { customer_id: 'c2', client_name_snapshot: 'Outro cliente' }

describe('quoteHeaderPatch', () => {
  it('tipo de desconto sem valor vira sem desconto', () => {
    const patch = quoteHeaderPatch(
      quote,
      { ...values, discount_kind: 'percent' },
      sellers,
      customer,
    )
    expect(patch.discount_kind).toBeNull()
    expect(patch.discount_value).toBeNull()
  })

  it('o valor do frete só é gravado no frete com valor', () => {
    const patch = (mode: 'tbd' | 'free' | 'charged') =>
      quoteHeaderPatch(
        quote,
        { ...values, freight_mode: mode, freight_value: 80 },
        sellers,
        customer,
      )
    expect(patch('charged').freight_value).toBe(80)
    expect(patch('free').freight_value).toBeNull()
    expect(patch('tbd').freight_value).toBeNull()
  })

  it('sem vendedor não há comissão nem nome', () => {
    const patch = quoteHeaderPatch(quote, { ...values, seller_id: null }, sellers, customer)
    expect(patch.commission_rate).toBeNull()
    expect(patch.seller_name_snapshot).toBeNull()
  })

  it('mesmo vendedor mantém o nome histórico; vendedor novo grava o nome atual', () => {
    expect(quoteHeaderPatch(quote, values, sellers, customer)).not.toHaveProperty(
      'seller_name_snapshot',
    )
    expect(
      quoteHeaderPatch(quote, { ...values, seller_id: 's2' }, sellers, customer)
        .seller_name_snapshot,
    ).toBe('Bia')
  })
})

describe('previewQuote', () => {
  it('mostra o que está no formulário, sem perder o resto do orçamento', () => {
    const preview = previewQuote(
      quote,
      { ...values, doc_type: 'order', delivery_days: 10, has_artwork: true },
      sellers,
      customer,
    )
    expect(preview).toMatchObject({
      id: 'q1',
      sequence_number: 15,
      doc_type: 'order',
      delivery_days: 10,
      has_artwork: true,
      client_name_snapshot: 'Outro cliente',
      seller_name_snapshot: 'Nome antigo',
    })
  })
})
