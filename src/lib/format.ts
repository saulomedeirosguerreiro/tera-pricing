/** pt-BR number/currency formatting, ported from the original sketch's brl/n1/pct/hm helpers
 * (docs/esboco-original.html:434-441). `money`/`percent` also accept `null` — the SQL RPC
 * returns NULL where the TS engine would produce NaN (Postgres numeric has no NaN). */

const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const oneDecimalFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

export function money(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return currencyFormatter.format(value)
}

export function percent(fraction: number | null | undefined): string {
  if (fraction == null || !Number.isFinite(fraction)) return '—'
  return `${oneDecimalFormatter.format(fraction * 100)}%`
}

export function oneDecimal(value: number): string {
  return oneDecimalFormatter.format(value)
}

/** Semente de rascunho de input pt-BR: 3.8 -> "3,80"; null/NaN -> "". */
export function decimalText(value: number | null | undefined, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return ''
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

/** "1.234,50" / "1234,5" / "1234.5" -> número; vazio -> NaN. Inverso de decimalText. */
export function parseMoneyInput(value: string): number {
  const text = value.trim().replace(/\s|R\$/g, '')
  if (text === '') return NaN
  const normalized = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text
  return Number(normalized)
}

/** Minutes -> "4h53" / "45 min", same rule as the sketch's hm(). */
export function minutesLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const remainder = Math.round(minutes % 60)
  return hours ? `${hours}h${String(remainder).padStart(2, '0')}` : `${remainder} min`
}

/** Days (possibly fractional) -> "4h53" when under a day, "N,N dias" otherwise — same rule the
 * sketch's results panel uses for production lead time. */
export function daysLabel(days: number, hours: number): string {
  return days < 1 ? minutesLabel(hours * 60) : `${oneDecimal(days)} dias`
}
