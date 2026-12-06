import type { CalcBase, CalcPlateResult, CalcProfile } from './types'

/**
 * One plate/bed with `n` units: prep, color-change swaps, purge and tower are fixed per plate
 * (not divided across units); only per-unit print time scales with `n`. Exact port of
 * `Calc.plate` from the original sketch.
 */
export function plate(b: CalcBase, n: number, profile: CalcProfile): CalcPlateResult {
  const minutes = b.prep + b.swapMin + n * b.unitMin
  const hours = minutes / 60
  return {
    n,
    minutes,
    grams: n * b.partG + b.wasteG,
    material: n * b.partCost,
    waste: b.wasteCost,
    energy: ((hours * profile.printer_watts) / 1000) * profile.kwh_price,
    machine:
      hours *
      (profile.printer_price / Math.max(1, profile.printer_life_hours) + profile.maintenance_hour),
    labor: (profile.plate_setup_min / 60) * profile.labor_rate_hour,
  }
}
