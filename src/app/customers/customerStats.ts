import type { Customer } from '../../lib/api/customers'
import type { Quote } from '../../lib/api/quotes'
import { money } from '../../lib/format'
import {
  freightAmount,
  quoteDiscount,
  quoteTotal,
  type ModelingInput,
} from '../../lib/quotes/totals'

export function quoteModeling(quote: Quote): ModelingInput {
  return {
    on: quote.modeling_on,
    mode: quote.modeling_mode === 'fixed' ? 'fixed' : 'hours',
    hours: quote.modeling_hours,
    rate: quote.modeling_rate,
    fixed: quote.modeling_fixed,
  }
}

export function quotesByCustomer(quotes: Quote[]): Map<string, Quote[]> {
  const map = new Map<string, Quote[]>()
  for (const quote of quotes) {
    if (!quote.customer_id) continue
    const list = map.get(quote.customer_id) ?? []
    list.push(quote)
    map.set(quote.customer_id, list)
  }
  return map
}

export function totalOfQuote(
  quote: Quote,
  itemTotalsByQuote: Record<string, number[]>,
  defaultModelRate: number,
): number {
  return quoteTotal(
    itemTotalsByQuote[quote.id] ?? [],
    quoteModeling(quote),
    defaultModelRate,
    quoteDiscount(quote),
    freightAmount(quote),
  )
}

/** Base da comissão: o total do documento sem o frete (como commission_base no banco). */
export function commissionBaseOfQuote(
  quote: Quote,
  itemTotalsByQuote: Record<string, number[]>,
  defaultModelRate: number,
): number {
  return totalOfQuote(quote, itemTotalsByQuote, defaultModelRate) - freightAmount(quote)
}

export function acceptedTotal(
  quotes: Quote[],
  itemTotalsByQuote: Record<string, number[]>,
  defaultModelRate: number,
): number {
  return quotes
    .filter((quote) => quote.status === 'accepted')
    .reduce((sum, quote) => sum + totalOfQuote(quote, itemTotalsByQuote, defaultModelRate), 0)
}

/** "mar/2026". */
export function monthYear(iso: string): string {
  const date = new Date(iso)
  const month = date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
  return `${month}/${date.getFullYear()}`
}

export function countLabel(count: number): string {
  return `${count} ${count === 1 ? 'orçamento' : 'orçamentos'}`
}

export function summaryLine(customer: Customer, quoteCount: number, acceptedSum: number): string {
  return `Cliente desde ${monthYear(customer.created_at)} · ${countLabel(quoteCount)} · ${money(acceptedSum)} aceitos`
}
