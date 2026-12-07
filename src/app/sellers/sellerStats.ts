import type { Quote } from '../../lib/api/quotes'
import type { Seller } from '../../lib/api/sellers'
import { formatPhone } from '../../lib/br'
import { money } from '../../lib/format'
import { commissionAmount } from '../../lib/quotes/commission'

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

/** Vendido (aceitos) e comissão desses aceitos — base para o futuro relatório de comissões. */
export function sellerTotals(quotes: Quote[], totalOf: (quote: Quote) => number) {
  let sold = 0
  let commission = 0
  for (const quote of quotes) {
    if (quote.status !== 'accepted') continue
    const total = totalOf(quote)
    sold += total
    commission += commissionAmount(total, quote.commission_rate)
  }
  return { sold, commission }
}

export function sellerSummary(count: number, sold: number, commission: number): string {
  const docs = `${count} ${count === 1 ? 'documento' : 'documentos'}`
  return `${docs} · ${money(sold)} em aceitos · comissão ${money(commission)}`
}

export function sellerContactLine(seller: Seller): string {
  return [seller.phone ? formatPhone(seller.phone) : null, seller.email].filter(Boolean).join(' · ')
}
