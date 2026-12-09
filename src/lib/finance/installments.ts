/**
 * Parcelas de um valor: a divisão é feita em centavos e a sobra vai na última parcela, para a
 * soma bater sempre com o total. Datas são "aaaa-mm-dd" (uma data, não um instante).
 */
export type PlanRow = { amount: number; dueDate: string }

const toCents = (value: number) => Math.round(value * 100)

export function splitAmount(total: number, count: number): number[] {
  if (!Number.isFinite(total) || total <= 0 || !Number.isInteger(count) || count < 1) return []
  const cents = toCents(total)
  const base = Math.floor(cents / count)
  return Array.from({ length: count }, (_, i) =>
    i === count - 1 ? (cents - base * (count - 1)) / 100 : base / 100,
  )
}

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return iso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
}

/** Mesmo dia nos meses seguintes; dia 31 num mês de 30 vira o último dia do mês. */
export function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1 + months, 1))
  const lastDay = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate()
  return iso(first.getUTCFullYear(), first.getUTCMonth() + 1, Math.min(d, lastDay))
}

export type PlanPreset = 'single' | 'half' | 'monthly'

/**
 * - single:  tudo numa data.
 * - half:    entrada de 50% na primeira data e o saldo `gapDays` depois.
 * - monthly: `count` parcelas iguais, uma por mês a partir da primeira data.
 */
export function buildPlan(
  preset: PlanPreset,
  total: number,
  firstDate: string,
  options: { count?: number; gapDays?: number } = {},
): PlanRow[] {
  if (preset === 'single')
    return splitAmount(total, 1).map((amount) => ({ amount, dueDate: firstDate }))
  if (preset === 'half') {
    const gap = options.gapDays ?? 15
    return splitAmount(total, 2).map((amount, i) => ({
      amount,
      dueDate: i === 0 ? firstDate : addDays(firstDate, gap),
    }))
  }
  return splitAmount(total, options.count ?? 2).map((amount, i) => ({
    amount,
    dueDate: addMonths(firstDate, i),
  }))
}

export function planTotal(rows: Pick<PlanRow, 'amount'>[]): number {
  return (
    rows.reduce((sum, row) => sum + (Number.isFinite(row.amount) ? toCents(row.amount) : 0), 0) /
    100
  )
}
