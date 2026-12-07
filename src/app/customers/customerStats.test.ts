import { describe, expect, it } from 'vitest'
import type { Quote } from '../../lib/api/quotes'
import { acceptedTotal, countLabel, quotesByCustomer } from './customerStats'

function makeQuote(partial: Partial<Quote>): Quote {
  return {
    id: 'q',
    customer_id: 'c1',
    status: 'draft',
    modeling_on: false,
    modeling_mode: 'hours',
    modeling_hours: 0,
    modeling_rate: null,
    modeling_fixed: 0,
    ...partial,
  } as Quote
}

describe('customerStats', () => {
  it('agrupa orçamentos por cliente e ignora os sem cliente', () => {
    const map = quotesByCustomer([
      makeQuote({ id: 'a' }),
      makeQuote({ id: 'b', customer_id: null }),
      makeQuote({ id: 'c', customer_id: 'c2' }),
    ])
    expect(map.get('c1')?.length).toBe(1)
    expect(map.get('c2')?.length).toBe(1)
    expect(map.size).toBe(2)
  })

  it('soma só os orçamentos aceitos, incluindo modelagem', () => {
    const quotes = [
      makeQuote({ id: 'a', status: 'accepted' }),
      makeQuote({
        id: 'b',
        status: 'accepted',
        modeling_on: true,
        modeling_fixed: 50,
        modeling_mode: 'fixed',
      }),
      makeQuote({ id: 'c', status: 'sent' }),
    ]
    const totals = { a: [100, 20], b: [10], c: [999] }
    expect(acceptedTotal(quotes, totals, 80)).toBe(180)
  })

  it('pluraliza', () => {
    expect(countLabel(1)).toBe('1 orçamento')
    expect(countLabel(0)).toBe('0 orçamentos')
  })
})
