/**
 * Pure aggregation, ported from the original sketch's quoteData() (docs/esboco-original.html:735):
 * a quote's total is the sum of its item totals plus the one-off 3D modeling service, if billed.
 * Kept separate from src/lib/api/quotes.ts so it can be unit-tested without a Supabase client.
 */

export type ModelingInput = {
  on: boolean
  mode: 'hours' | 'fixed'
  hours: number
  /** R$/h. null = use the organization's default_model_rate. */
  rate: number | null
  fixed: number
}

/** R$/h fallback when `rate` is null, mirrors index.html's `m.rate > 0 ? m.rate : s.modelRate`. */
export function modelingTotal(modeling: ModelingInput, defaultModelRate: number): number {
  if (!modeling.on) return 0
  if (modeling.mode === 'fixed') return modeling.fixed
  const rate = modeling.rate ?? defaultModelRate
  return modeling.hours * rate
}

export function quoteTotal(
  itemTotals: number[],
  modeling: ModelingInput,
  defaultModelRate: number,
): number {
  const itemsSum = itemTotals.reduce((sum, total) => sum + total, 0)
  return itemsSum + modelingTotal(modeling, defaultModelRate)
}
