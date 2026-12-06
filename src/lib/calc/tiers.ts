/** Parses `organizations.quantity_tiers` ("1, 10, 25, 50, 100, 250") into a sorted, deduplicated
 * list of up to 12 positive quantities. Exact port of the inline `tiers()` helper in the
 * original sketch. */
export function tiers(quantityTiers: string): number[] {
  const parsed = String(quantityTiers)
    .split(/[;,\s]+/)
    .map((x) => parseInt(x, 10))
    .filter((x) => x > 0)
  return [...new Set(parsed)].sort((a, b) => a - b).slice(0, 12)
}

/** Default selected quantity for a product's simulator: 50 if it's one of the tiers, otherwise
 * the middle tier — same rule as the original sketch's `state.selQ` fallback. */
export function defaultSelectedQuantity(tierList: number[]): number {
  if (tierList.length === 0) return 1
  if (tierList.includes(50)) return 50
  return tierList[Math.min(tierList.length - 1, Math.floor(tierList.length / 2))]
}
