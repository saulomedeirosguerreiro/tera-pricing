/**
 * Parses a duration string like "4h53m", "7m16s", "6m16s + 15m37s" (sums every match) into
 * minutes. A plain number (e.g. "90") is treated as already-in-minutes. Exact port of
 * `Calc.parseTime` from the original sketch (docs/esboco-original.html).
 *
 * Postgres already computes this once, at write time, into the `*_minutes` generated columns
 * (see `parse_duration_minutes()` in supabase/migrations) — the calc engine's "production" path
 * (base/plate/quote) consumes those precomputed minutes directly and never calls this again.
 * This port stays for live client-side preview (e.g. showing "= 4h53m" as the user types) and so
 * it has its own golden tests against the original numbers.
 */
export function parseTime(input: string | number | null | undefined): number {
  if (input == null) return 0
  const normalized = String(input).toLowerCase().replace(',', '.')
  let total = 0
  let found = false
  const matcher = /(\d+(?:\.\d+)?)\s*(d|h|m|s)/g
  let match: RegExpExecArray | null
  while ((match = matcher.exec(normalized))) {
    found = true
    const value = parseFloat(match[1])
    const unit = match[2]
    total +=
      unit === 'd' ? value * 1440 : unit === 'h' ? value * 60 : unit === 'm' ? value : value / 60
  }
  if (!found) {
    const value = parseFloat(normalized)
    return Number.isFinite(value) ? value : 0
  }
  return total
}
