/**
 * Shapes the calc engine operates on. Field names match the Supabase schema columns 1:1 (see the
 * mapping table in docs/04-motor-de-calculo.md) so callers can pass query results straight
 * through without a translation layer.
 */

export interface CalcFilament {
  model_grams: number
  support_grams: number
  purge_grams: number
  tower_grams: number
  /** R$/kg. null = use the operation profile's filament_price_kg. */
  price_per_kg: number | null
}

export interface CalcProduct {
  units_in_slice: number
  /** null = use units_in_slice (index.html bug fixed: 0 is never a valid sentinel here). */
  max_per_plate: number | null
  /** Minutes — already parsed by Postgres' `parse_duration_minutes()`, not raw text. */
  slice_time_minutes: number
  prep_time_minutes: number
  color_changes: number
  post_processing_min: number
  packaging_cost: number
  filaments: CalcFilament[]
}

export interface CalcProfile {
  filament_price_kg: number
  kwh_price: number
  printer_watts: number
  printer_price: number
  printer_life_hours: number
  maintenance_hour: number
  swap_seconds: number
  machines: number
  hours_per_day: number
  labor_rate_hour: number
  plate_setup_min: number
  order_setup_min: number
  fail_rate_pct: number
  price_mode: 'cascade' | 'margin'
  guard_pct: number
  profit_pct: number
  tax_on_top: 'yes' | 'no'
  margin_pct: number
  tax_pct: number
  fees_pct: number
  commission_pct: number
  round_step: number
  reseller_markup: number
}

export interface CalcBase {
  /** Units present on the reference slice (>= 1). */
  k: number
  /** Part grams per unit (model+support, summed across filaments). */
  partG: number
  /** Part cost per unit (R$). */
  partCost: number
  /** Waste grams per plate (purge+tower, fixed regardless of how many units share the plate). */
  wasteG: number
  /** Waste cost per plate (R$). */
  wasteCost: number
  prep: number
  total: number
  swapMin: number
  unitMin: number
  warnings: string[]
}

export interface CalcPlateResult {
  n: number
  minutes: number
  grams: number
  material: number
  waste: number
  energy: number
  machine: number
  labor: number
}

export interface CalcQuotePartsPerUnit {
  material: number
  waste: number
  energy: number
  machine: number
  labor: number
  packaging: number
  failure: number
  taxes: number
  guard: number
  profit: number
}

export interface CalcQuoteResult {
  Q: number
  per: number
  plates: number
  b: CalcBase
  errors: string[]
  warnings: string[]
  unitCost: number
  price: number
  breakEven: number
  total: number
  profitU: number
  profitPct: number
  profitOnCost: number
  taxesU: number
  guardU: number
  costGuard: number
  profitGross: number
  cascade: boolean
  retail: number
  hours: number
  days: number
  grams: number
  wasteG: number
  wastePct: number
  parts: CalcQuotePartsPerUnit
}
