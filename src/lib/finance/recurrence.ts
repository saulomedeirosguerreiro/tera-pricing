import { addDays, addMonths } from './installments'

/**
 * Recorrência: um modelo (aluguel, internet, mensalidade) que gera contas a pagar/receber. Quem
 * gera é o banco; aqui fica a prévia das datas e o texto que descreve a regra.
 */
export type Frequency =
  'weekly' | 'biweekly' | 'monthly' | 'bimonthly' | 'quarterly' | 'semiannual' | 'yearly'

export const FREQUENCY_OPTIONS: { value: Frequency; label: string }[] = [
  { value: 'weekly', label: 'Semanal' },
  { value: 'biweekly', label: 'Quinzenal' },
  { value: 'monthly', label: 'Mensal' },
  { value: 'bimonthly', label: 'Bimestral' },
  { value: 'quarterly', label: 'Trimestral' },
  { value: 'semiannual', label: 'Semestral' },
  { value: 'yearly', label: 'Anual' },
]

const MONTH_STEP: Partial<Record<Frequency, number>> = {
  monthly: 1,
  bimonthly: 2,
  quarterly: 3,
  semiannual: 6,
  yearly: 12,
}

/** A n-ésima data (a partir de 0). Meses contam da primeira data: dia 31 volta a ser 31. */
export function occurrenceDate(start: string, frequency: Frequency, n: number): string {
  if (frequency === 'weekly') return addDays(start, 7 * n)
  if (frequency === 'biweekly') return addDays(start, 14 * n)
  return addMonths(start, (MONTH_STEP[frequency] ?? 1) * n)
}

type Schedule = {
  frequency: Frequency
  start_date: string
  end_date: string | null
  max_occurrences: number | null
}

/** As próximas `count` datas a partir de `from` (inclusive), respeitando o término. */
export function nextOccurrences(schedule: Schedule, from: string, count: number): string[] {
  const dates: string[] = []
  if (!/^\d{4}-\d{2}-\d{2}$/.test(schedule.start_date)) return dates
  for (let n = 0; n < 600 && dates.length < count; n++) {
    if (schedule.max_occurrences != null && n >= schedule.max_occurrences) break
    const date = occurrenceDate(schedule.start_date, schedule.frequency, n)
    if (schedule.end_date && date > schedule.end_date) break
    if (date >= from) dates.push(date)
  }
  return dates
}

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** "Mensal, todo dia 10" · "Semanal, toda segunda" · "Quinzenal, a cada 14 dias". */
export function scheduleLabel(frequency: Frequency, start: string): string {
  const label = FREQUENCY_OPTIONS.find((f) => f.value === frequency)?.label ?? ''
  const [y, m, d] = start.split('-').map(Number)
  if (!y || !m || !d) return label
  if (frequency === 'biweekly') return `${label}, a cada 14 dias`
  if (frequency === 'weekly') {
    const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
    const every = weekday === 'domingo' || weekday === 'sábado' ? 'todo' : 'toda'
    return `${label}, ${every} ${weekday}`
  }
  if (frequency === 'yearly') return `${label}, todo ${d}/${MONTHS[m - 1]}`
  return `${label}, todo dia ${d}`
}

export function endLabel(schedule: Pick<Schedule, 'end_date' | 'max_occurrences'>): string {
  if (schedule.max_occurrences != null) {
    return schedule.max_occurrences === 1 ? '1 vez' : `${schedule.max_occurrences} vezes`
  }
  if (schedule.end_date) {
    const [y, m, d] = schedule.end_date.split('-')
    return `até ${d}/${m}/${y}`
  }
  return 'sem data para acabar'
}
