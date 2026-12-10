import { describe, expect, it } from 'vitest'
import type { Quote } from '../../lib/api/quotes'
import {
  acceptedTotal,
  commissionBaseOfQuote,
  countLabel,
  quotesByCustomer,
  totalOfQuote,
} from './customerStats'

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

  it('o frete cobrado entra no total do documento, mas não na base da comissão', () => {
    const quote = makeQuote({ id: 'a', freight_mode: 'charged', freight_value: 80 })
    expect(totalOfQuote(quote, { a: [1000] }, 80)).toBe(1080)
    expect(commissionBaseOfQuote(quote, { a: [1000] }, 80)).toBe(1000)
    const free = makeQuote({ id: 'a', freight_mode: 'free', freight_value: null })
    expect(totalOfQuote(free, { a: [1000] }, 80)).toBe(1000)
  })

  it('pluraliza', () => {
    expect(countLabel(1)).toBe('1 orçamento')
    expect(countLabel(0)).toBe('0 orçamentos')
  })
})
