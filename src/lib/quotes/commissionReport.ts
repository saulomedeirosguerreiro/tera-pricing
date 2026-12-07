import type { Quote } from '../api/quotes'
import { money } from '../format'

/**
 * Comissões guardadas no pedido (migration 20261207000024). O banco decide o status e o valor:
 * pendente quando o pedido é aceito, cancelada com o pedido, paga = congelada. Aqui só se lê.
 */
export type CommissionStatus = 'pending' | 'paid' | 'cancelled'

export const COMMISSION_STATUS_LABEL: Record<CommissionStatus, string> = {
  pending: 'A pagar',
  paid: 'Paga',
  cancelled: 'Cancelada',
}

export function commissionStatusOf(
  quote: Pick<Quote, 'commission_status'>,
): CommissionStatus | null {
  const status = quote.commission_status
  return status === 'pending' || status === 'paid' || status === 'cancelled' ? status : null
}

/** "05/12/2026" a partir de "2026-12-05" (sem fuso: é uma data, não um instante). */
export function formatDay(isoDate: string | null | undefined): string {
  if (!isoDate) return '—'
  const [y, m, d] = isoDate.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

/** Hoje como "aaaa-mm-dd" no fuso do navegador (valor padrão da data de pagamento). */
export function todayIso(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/**
 * Comissão paga é congelada; se o pedido mudou depois, avisa para acerto manual.
 * `currentAmount` = quanto seria a comissão com o pedido como está agora.
 */
export function paidCommissionAlert(
  quote: Pick<Quote, 'commission_status' | 'commission_amount' | 'status'>,
  currentAmount: number,
): string | null {
  if (quote.commission_status !== 'paid') return null
  if (quote.status === 'cancelled') return 'Pedido cancelado após o pagamento.'
  if (quote.status !== 'accepted') return 'Pedido não está mais aceito desde o pagamento.'
  const paid = quote.commission_amount ?? 0
  if (Math.abs(currentAmount - paid) >= 0.01) {
    return `Pedido alterado após o pagamento: hoje a comissão seria ${money(currentAmount)}.`
  }
  return null
}

export type CommissionTotals = {
  /** Total vendido (base) das comissões não canceladas. */
  sold: number
  commission: number
  paid: number
  pending: number
  count: number
  cancelledCount: number
}

export const EMPTY_TOTALS: CommissionTotals = {
  sold: 0,
  commission: 0,
  paid: 0,
  pending: 0,
  count: 0,
  cancelledCount: 0,
}

const cents = (value: number) => Math.round(value * 100) / 100

export function commissionTotals(quotes: Quote[]): CommissionTotals {
  const totals = { ...EMPTY_TOTALS }
  for (const quote of quotes) {
    const status = commissionStatusOf(quote)
    if (!status) continue
    if (status === 'cancelled') {
      totals.cancelledCount += 1
      continue
    }
    const amount = quote.commission_amount ?? 0
    totals.count += 1
    totals.sold += quote.commission_base ?? 0
    totals.commission += amount
    if (status === 'paid') totals.paid += amount
    else totals.pending += amount
  }
  return {
    ...totals,
    sold: cents(totals.sold),
    commission: cents(totals.commission),
    paid: cents(totals.paid),
    pending: cents(totals.pending),
  }
}

export type SellerCommissionRow = { sellerId: string; name: string; totals: CommissionTotals }

/** Totais por vendedor, do maior "a pagar" para o menor. */
export function commissionsBySeller(
  quotes: Quote[],
  sellerName: (sellerId: string, quote: Quote) => string,
): SellerCommissionRow[] {
  const groups = new Map<string, Quote[]>()
  for (const quote of quotes) {
    if (!quote.seller_id || !commissionStatusOf(quote)) continue
    const list = groups.get(quote.seller_id) ?? []
    list.push(quote)
    groups.set(quote.seller_id, list)
  }
  return [...groups.entries()]
    .map(([sellerId, list]) => ({
      sellerId,
      name: sellerName(sellerId, list[0]),
      totals: commissionTotals(list),
    }))
    .sort((a, b) => b.totals.pending - a.totals.pending || a.name.localeCompare(b.name))
}

export type PeriodKey = 'this-month' | 'last-month' | 'this-year' | 'custom'

/** Intervalo [from, to] em "aaaa-mm-dd" (inclusivo) para os atalhos de período. */
export function periodRange(key: Exclude<PeriodKey, 'custom'>, now = new Date()) {
  const y = now.getFullYear()
  const m = now.getMonth()
  const iso = (date: Date) => todayIso(date)
  if (key === 'this-month') return { from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0)) }
  if (key === 'last-month') return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) }
  return { from: `${y}-01-01`, to: `${y}-12-31` }
}

/** Data (aaaa-mm-dd, fuso do navegador) em que o pedido foi aceito. */
export function soldDay(quote: Pick<Quote, 'sold_at'>): string | null {
  return quote.sold_at ? todayIso(new Date(quote.sold_at)) : null
}

export function inPeriod(quote: Pick<Quote, 'sold_at'>, from: string, to: string): boolean {
  const day = soldDay(quote)
  return day != null && day >= from && day <= to
}
