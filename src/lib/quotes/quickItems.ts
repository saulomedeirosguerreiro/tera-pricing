/** "1.234,50" / "1234,5" / "1234.5" -> número; vazio -> NaN. */
export function parseMoneyInput(value: string): number {
  const text = value.trim().replace(/\s|R\$/g, '')
  if (text === '') return NaN
  const normalized = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text
  return Number(normalized)
}
