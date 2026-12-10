import { describe, expect, it } from 'vitest'
import { ordersTotalForMonth, statusCounts } from './summary'
import type { Quote } from '../api/quotes'

function makeQuote(overrides: Partial<Quote>): Quote {
  return {
    id: 'q1',
    organization_id: 'org1',
    sequence_year: 2026,
    sequence_number: 1,
    doc_type: 'quote',
    status: 'draft',
    customer_id: null,
    client_name_snapshot: 'Cliente',
    client_contact: '',
    validity_days: 15,
    payment_terms: '',
    delivery_terms: '',
    notes: '',
    show_images: true,
    is_quick: false,
    discount_kind: null,
    discount_value: null,
    seller_id: null,
    delivery_days: null,
    has_artwork: false,
    freight_mode: 'tbd',
    freight_value: null,
    commission_status: null,
    commission_base: null,
    commission_amount: null,
    sold_at: null,
    commission_paid_at: null,
    commission_paid_by: null,
    seller_name_snapshot: null,
    commission_rate: null,
    modeling_on: false,
    modeling_mode: 'hours',
    modeling_hours: 0,
    modeling_rate: null,
    modeling_fixed: 0,
    modeling_days: 0,
    modeling_desc: '',
    payment_methods: ['pix', 'boleto', 'bank_transfer'],
    created_by: null,
    created_at: '2026-06-15T10:00:00Z',
    updated_at: '2026-06-15T10:00:00Z',
    ...overrides,
  }
}

describe('statusCounts', () => {
  it('conta cada status separadamente', () => {
    const quotes = [
      makeQuote({ id: '1', status: 'draft' }),
      makeQuote({ id: '2', status: 'draft' }),
      makeQuote({ id: '3', status: 'sent' }),
    ]
    expect(statusCounts(quotes)).toEqual({ draft: 2, sent: 1 })
  })

  it('devolve objeto vazio sem orçamentos', () => {
    expect(statusCounts([])).toEqual({})
  })
})

describe('ordersTotalForMonth', () => {
  // Midday timestamps, not midnight — getFullYear()/getMonth() read in the local timezone, so a
  // UTC midnight boundary would shift into the previous/next day (and month) on machines west of
  // UTC. Keeping every fixture well inside its intended day/month avoids that flakiness.
  const now = new Date('2026-06-20T12:00:00Z')

  it('soma só pedidos (não orçamentos) criados no mesmo mês/ano de `now`', () => {
    const quotes = [
      makeQuote({ id: '1', doc_type: 'order', created_at: '2026-06-01T12:00:00Z' }),
      makeQuote({ id: '2', doc_type: 'quote', created_at: '2026-06-02T12:00:00Z' }),
      makeQuote({ id: '3', doc_type: 'order', created_at: '2026-05-30T12:00:00Z' }),
    ]
    const totals = { '1': [100, 50] }
    expect(ordersTotalForMonth(quotes, totals, 80, now)).toBe(150)
  })

  it('inclui o total da modelagem 3D quando ligada', () => {
    const quotes = [
      makeQuote({
        id: '1',
        doc_type: 'order',
        created_at: '2026-06-05T12:00:00Z',
        modeling_on: true,
        modeling_mode: 'fixed',
        modeling_fixed: 200,
      }),
    ]
    expect(ordersTotalForMonth(quotes, { '1': [100] }, 80, now)).toBe(300)
  })

  it('devolve zero sem pedidos no mês', () => {
    expect(ordersTotalForMonth([], {}, 80, now)).toBe(0)
  })
})
