import { supabase } from '../supabase/client'

/**
 * Row shape of `calculate_quote_tiers()` (supabase/migrations/20261206000016) — the operator-safe
 * twin of src/lib/calc/quote.ts. Deliberately narrower than CalcQuoteResult: never unit_cost,
 * break_even, parts, guard, profit or cost_guard. See docs/04-motor-de-calculo.md.
 */
export interface QuoteTierRow {
  quantity: number
  price: number | null
  total: number | null
  retail: number | null
  per_plate: number
  plates: number
  hours: number
  days: number
  waste_pct: number
  warnings: string[]
  errors: string[]
}

/** For roles that cannot read operation_profiles (operator): runs the pricing formula
 * server-side and returns only the safe, derived fields — one row per quantity in `quantities`. */
export async function calculateQuoteTiers(
  productId: string,
  quantities: number[],
): Promise<QuoteTierRow[]> {
  const { data, error } = await supabase.rpc('calculate_quote_tiers', {
    p_product_id: productId,
    p_quantities: quantities,
  })
  if (error) throw error
  return data
}
