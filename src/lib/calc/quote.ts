import { base } from './base'
import { plate } from './plate'
import { roundUp } from './roundUp'
import type { CalcPlateResult, CalcProduct, CalcProfile, CalcQuoteResult } from './types'

function sumPlates(plates: CalcPlateResult[], key: keyof CalcPlateResult): number {
  return plates.reduce((acc, p) => acc + p[key], 0)
}

/**
 * Full cost and price for an order of `quantity` units. Exact port of `Calc.quote` from the
 * original sketch (docs/esboco-original.html) — see docs/04-motor-de-calculo.md for the
 * field-by-field mapping from the sketch's camelCase settings to this schema's snake_case columns,
 * and for the hand-computed fixtures this function is tested against.
 */
export function quote(
  product: CalcProduct,
  profile: CalcProfile,
  quantity: number,
): CalcQuoteResult {
  const b = base(product, profile)
  const Q = Math.max(1, Math.round(quantity))
  const per = Math.max(1, Math.min(Math.round(product.max_per_plate ?? b.k), Q))
  const full = Math.floor(Q / per)
  const rest = Q % per

  const plates: CalcPlateResult[] = []
  for (let i = 0; i < full; i++) plates.push(plate(b, per, profile))
  if (rest) plates.push(plate(b, rest, profile))
  const sum = (key: keyof CalcPlateResult) => sumPlates(plates, key)

  const material = sum('material')
  const waste = sum('waste')
  const energy = sum('energy')
  const machine = sum('machine')
  const plateLabor = sum('labor')
  const prod = material + waste + energy + machine + plateLabor
  const failRate = Math.min(0.9, Math.max(0, profile.fail_rate_pct / 100))
  const failure = (prod * failRate) / (1 - failRate)

  const labor =
    plateLabor +
    ((Q * product.post_processing_min) / 60) * profile.labor_rate_hour +
    (profile.order_setup_min / 60) * profile.labor_rate_hour
  const packaging = Q * product.packaging_cost
  const cost = material + waste + energy + machine + labor + packaging + failure
  const unitCost = cost / Q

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

  const hours = sum('minutes') / 60
  const grams = sum('grams')
  const wasteG = plates.length * b.wasteG

  return {
    Q,
    per,
    plates: plates.length,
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
    hours,
    days: hours / (Math.max(1, profile.machines) * Math.max(1, profile.hours_per_day)),
    grams,
    wasteG,
    wastePct: grams ? wasteG / grams : 0,
    parts: {
      material: material / Q,
      waste: waste / Q,
      energy: energy / Q,
      machine: machine / Q,
      labor: labor / Q,
      packaging: packaging / Q,
      failure: failure / Q,
      taxes: taxesU,
      guard: guardU,
      profit: profitU,
    },
  }
}
