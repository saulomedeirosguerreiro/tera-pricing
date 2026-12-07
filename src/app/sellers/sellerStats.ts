import type { Quote } from '../../lib/api/quotes'
import type { Seller } from '../../lib/api/sellers'
import { formatPhone } from '../../lib/br'
import { money } from '../../lib/format'
import { commissionTotals } from '../../lib/quotes/commissionReport'

export function quotesBySeller(quotes: Quote[]): Map<string, Quote[]> {
  const map = new Map<string, Quote[]>()
  for (const quote of quotes) {
    if (!quote.seller_id) continue
    const list = map.get(quote.seller_id) ?? []
    list.push(quote)
    map.set(quote.seller_id, list)
  }
  return map
}

/** "3 documentos · R$ 1.200,00 vendidos · comissão R$ 84,00 (R$ 24,00 a pagar)". */
export function sellerSummary(quotes: Quote[]): string {
  const count = quotes.length
  const docs = `${count} ${count === 1 ? 'documento' : 'documentos'}`
  const totals = commissionTotals(quotes)
  if (totals.count === 0) return `${docs} · nenhuma venda aceita`
  const pending = totals.pending > 0 ? ` (${money(totals.pending)} a pagar)` : ''
  return `${docs} · ${money(totals.sold)} vendidos · comissão ${money(totals.commission)}${pending}`
}

export function sellerContactLine(seller: Seller): string {
  return [seller.phone ? formatPhone(seller.phone) : null, seller.email].filter(Boolean).join(' · ')
}
