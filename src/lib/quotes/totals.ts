/**
 * Pure aggregation, ported from the original sketch's quoteData() (docs/esboco-original.html:735):
 * a quote's total is the sum of its item totals plus the one-off 3D modeling service, if billed.
 * Kept separate from src/lib/api/quotes.ts so it can be unit-tested without a Supabase client.
 */

import { documentDiscountAmount, toDiscount, type Discount } from './discount'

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

/** Frete do documento: a combinar (nada definido), grátis ou cobrado (freight_value). */
export type FreightMode = 'tbd' | 'free' | 'charged'

export function freightMode(value: string | null | undefined): FreightMode {
  return value === 'free' || value === 'charged' ? value : 'tbd'
}

/** Quanto de frete entra no total: só o frete cobrado. Espelha _quote_freight() do banco. */
export function freightAmount(quote: {
  freight_mode: string | null
  freight_value: number | null
}): number {
  return freightMode(quote.freight_mode) === 'charged' ? (quote.freight_value ?? 0) : 0
}

/**
 * Total do documento: itens (já com o desconto de cada item) + modelagem − desconto do documento
 * + frete. O frete entra depois do desconto (o percentual não incide sobre ele) e não faz parte da
 * base da comissão nem da margem: para essas contas, chame sem `freight`.
 */
export function quoteTotal(
  itemTotals: number[],
  modeling: ModelingInput,
  defaultModelRate: number,
  discount: Discount = null,
  freight = 0,
): number {
  const itemsSum = itemTotals.reduce((sum, total) => sum + total, 0)
  const subtotal = itemsSum + modelingTotal(modeling, defaultModelRate)
  return subtotal - documentDiscountAmount(subtotal, discount) + freight
}

/** O desconto do documento guardado na linha de quotes. */
export function quoteDiscount(quote: {
  discount_kind: string | null
  discount_value: number | null
}): Discount {
  return toDiscount(quote.discount_kind, quote.discount_value)
}
