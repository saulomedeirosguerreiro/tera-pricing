import { freightAmount, quoteDiscount, quoteTotal, type ModelingInput } from './totals'
import type { Quote } from '../api/quotes'

/** How many quotes/orders fall in each status — drives the Dashboard's status chips. */
export function statusCounts(quotes: Pick<Quote, 'status'>[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const q of quotes) counts[q.status] = (counts[q.status] ?? 0) + 1
  return counts
}

function modelingInput(quote: Quote): ModelingInput {
  return {
    on: quote.modeling_on,
    mode: quote.modeling_mode === 'fixed' ? 'fixed' : 'hours',
    hours: quote.modeling_hours,
    rate: quote.modeling_rate,
    fixed: quote.modeling_fixed,
  }
}

/** Sum of every `doc_type: 'order'` quote created in the same calendar month/year as `now`
 * (defaults to the real current date; a fixed `now` makes this deterministic in tests). */
export function ordersTotalForMonth(
  quotes: Quote[],
  itemTotalsByQuote: Record<string, number[]>,
  defaultModelRate: number,
  now: Date = new Date(),
): number {
  const year = now.getFullYear()
  const month = now.getMonth()
  return quotes
    .filter((q) => {
      if (q.doc_type !== 'order') return false
      const createdAt = new Date(q.created_at)
      return createdAt.getFullYear() === year && createdAt.getMonth() === month
    })
    .reduce(
      (sum, q) =>
        sum +
        quoteTotal(
          itemTotalsByQuote[q.id] ?? [],
          modelingInput(q),
          defaultModelRate,
          quoteDiscount(q),
          freightAmount(q),
        ),
      0,
    )
}
