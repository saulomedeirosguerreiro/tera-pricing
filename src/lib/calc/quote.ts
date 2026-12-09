import { base } from './base'
import { roundUp } from './roundUp'
import type { CalcProduct, CalcProfile, CalcQuoteResult } from './types'

/**
 * Full cost and price for an order of `quantity` units. Every unit is priced on its own (no
 * plate-sharing of waste/setup time across a batch): the per-unit cost is constant regardless of
 * quantity, and `quantity` only scales the total and the lead-time estimate.
 */
export function quote(
  product: CalcProduct,
  profile: CalcProfile,
  quantity: number,
): CalcQuoteResult {
  const b = base(product, profile)
  const Q = Math.max(1, Math.round(quantity))

  const minutes = b.prep + b.swapMin + b.unitMin
  const hours = minutes / 60

  const material = b.partCost
  const waste = b.wasteCost
  const energy = ((hours * profile.printer_watts) / 1000) * profile.kwh_price
  const machine =
    hours *
    (profile.printer_price / Math.max(1, profile.printer_life_hours) + profile.maintenance_hour)
  const labor =
    ((profile.plate_setup_min + profile.order_setup_min + product.post_processing_min) / 60) *
    profile.labor_rate_hour
  const packaging = product.packaging_cost

  const prod = material + waste + energy + machine + labor
  const failRate = Math.min(0.9, Math.max(0, profile.fail_rate_pct / 100))
  const failure = (prod * failRate) / (1 - failRate)

  const unitCost = material + waste + energy + machine + labor + packaging + failure

  const deduct = (profile.tax_pct + profile.fees_pct + profile.commission_pct) / 100
  const errors: string[] = []
  const cascade = profile.price_mode !== 'margin'
  const guardU = cascade ? (unitCost * profile.guard_pct) / 100 : 0
  const costGuard = unitCost + guardU

  let raw: number
  if (cascade) {
    const gross = costGuard * (1 + profile.profit_pct / 100)
    if (profile.tax_on_top === 'yes' && 1 - deduct <= 0.01) {
      errors.push('Impostos + taxas + comissão somam 100% ou mais do preço. Reduza algum deles.')
    }
    raw = profile.tax_on_top === 'yes' ? (1 - deduct > 0.01 ? gross / (1 - deduct) : NaN) : gross
  } else {
    const denom = 1 - deduct - profile.margin_pct / 100
    if (denom <= 0.01) {
      errors.push('Impostos + taxas + margem somam 100% ou mais do preço. Reduza algum deles.')
    }
    raw = denom > 0.01 ? unitCost / denom : NaN
  }

  const price = roundUp(raw, profile.round_step)
  const breakEven = unitCost / (1 - deduct)
  const taxesU = price * deduct
  const profitU = price - costGuard - taxesU
  const profitGross = price - costGuard - (profile.tax_on_top === 'yes' ? taxesU : 0)
  if (cascade && profitU < 0) {
    errors.push(
      'Os impostos são maiores que o lucro. Aumente o lucro ou some os impostos ao preço.',
    )
  }

  const grams = b.partG + b.wasteG

  return {
    Q,
    b,
    errors,
    warnings: b.warnings,
    unitCost,
    price,
    breakEven,
    total: price * Q,
    profitU,
    profitPct: price > 0 ? profitU / price : 0,
    profitOnCost: costGuard > 0 ? profitU / costGuard : 0,
    taxesU,
    guardU,
    costGuard,
    profitGross,
    cascade,
    retail: roundUp(price * profile.reseller_markup, 1),
    hours: hours * Q,
    days: (hours * Q) / (Math.max(1, profile.machines) * Math.max(1, profile.hours_per_day)),
    grams: grams * Q,
    wasteG: b.wasteG * Q,
    wastePct: grams ? b.wasteG / grams : 0,
    parts: {
      material,
      waste,
      energy,
      machine,
      labor,
      packaging,
      failure,
      taxes: taxesU,
      guard: guardU,
      profit: profitU,
    },
  }
}
