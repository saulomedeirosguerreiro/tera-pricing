import { useQueries } from '@tanstack/react-query'
import { calculateQuoteTiers, type QuoteTierRow } from '../../../lib/api/pricing'
import type { QuoteItemLine } from '../../../lib/api/quotes'

export type ItemTiming = { days: number; hours: number; plates: number }

/** Prazo e mesas de cada item (calculate_quote_tiers com a quantidade do item) e o somatório. */
export function useItemTiming(items: QuoteItemLine[]) {
  const results = useQueries({
    queries: items.map((item) => ({
      queryKey: ['quote-tiers', item.product_id, [item.quantity]],
      queryFn: () => calculateQuoteTiers(item.product_id!, [item.quantity]),
      enabled: !!item.product_id,
      staleTime: 60_000,
    })),
  })

  const byItem: Record<string, ItemTiming | undefined> = {}
  const totals: ItemTiming = { days: 0, hours: 0, plates: 0 }
  items.forEach((item, index) => {
    const row: QuoteTierRow | undefined = results[index]?.data?.[0]
    if (!row) return
    byItem[item.id] = { days: row.days, hours: row.hours, plates: row.plates }
    totals.days += row.days
    totals.hours += row.hours
    totals.plates += row.plates
  })
  return { byItem, totals }
}
