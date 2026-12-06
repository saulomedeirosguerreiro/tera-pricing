import type { CalcBase, CalcProduct, CalcProfile } from './types'

/**
 * Per-product constants that don't change with order quantity. Exact port of `Calc.base` from
 * the original sketch, operating on the already-parsed `*_time_minutes` columns instead of raw
 * text (see types.ts).
 */
export function base(product: CalcProduct, profile: CalcProfile): CalcBase {
  const k = Math.max(1, Math.round(product.units_in_slice || 1))

  let partG = 0
  let partCost = 0
  let wasteG = 0
  let wasteCost = 0
  for (const filament of product.filaments) {
    const pricePerGram = (filament.price_per_kg ?? profile.filament_price_kg) / 1000
    const partGrams = (filament.model_grams + filament.support_grams) / k
    const wasteGrams = filament.purge_grams + filament.tower_grams
    partG += partGrams
    partCost += partGrams * pricePerGram
    wasteG += wasteGrams
    wasteCost += wasteGrams * pricePerGram
  }

  const prep = product.prep_time_minutes
  const total = product.slice_time_minutes
  let swapMin = ((product.color_changes || 0) * profile.swap_seconds) / 60
  const warnings: string[] = []
  let unitMin = (total - prep - swapMin) / k
  if (unitMin <= 0) {
    warnings.push(
      `O tempo das trocas (${product.color_changes} × ${profile.swap_seconds} s) passa do tempo total do fatiamento. Reduza o "tempo por troca" em Custos da operação. Por enquanto, as trocas foram ignoradas no tempo.`,
    )
    swapMin = 0
    unitMin = Math.max(0, (total - prep) / k)
  }

  return { k, partG, partCost, wasteG, wasteCost, prep, total, swapMin, unitMin, warnings }
}
