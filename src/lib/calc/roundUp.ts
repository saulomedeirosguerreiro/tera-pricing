/** Rounds `value` up to the next multiple of `step` (0/falsy step = no rounding). The `1e-9`
 * epsilon absorbs floating-point noise so an already-exact multiple doesn't get bumped up a step.
 * Exact port of `Calc.roundUp`. */
export function roundUp(value: number, step: number): number {
  if (!step) return value
  return Math.ceil(value / step - 1e-9) * step
}
