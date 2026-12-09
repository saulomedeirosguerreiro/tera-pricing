import { entryOpenAmount } from './entries'

/**
 * Números da visão geral do financeiro. Duas leituras que não se misturam: o realizado vem das
 * movimentações (dinheiro que entrou e saiu); o previsto vem das contas em aberto, na data de
 * vencimento. Transferências entre contas ficam fora de entradas e saídas.
 */
const DAY = 86_400_000
const cents = (value: number) => Math.round(value * 100) / 100
const toMs = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export function addDays(iso: string, days: number): string {
  return fromMs(toMs(iso) + days * DAY)
}
export function daysBetween(from: string, to: string): number {
  return Math.round((toMs(to) - toMs(from)) / DAY)
}

export type Range = { from: string; to: string }
export type Granularity = 'day' | 'week' | 'month'

type Move = {
  direction: string
  amount: number
  occurred_on: string
  category_id: string | null
  transfer_id: string | null
}
type Entry = {
  direction: string
  amount: number
  paid_amount: number
  due_date: string
  status: string
}

/** Até um mês, por dia; até uns quatro meses, por semana; acima disso, por mês. */
export function granularityFor(range: Range): Granularity {
  const days = daysBetween(range.from, range.to) + 1
  if (days <= 31) return 'day'
  return days <= 126 ? 'week' : 'month'
}

/** Período "Tudo": da primeira movimentação até hoje (ou até a última, se lançada à frente). */
export function spanOf(transactions: Pick<Move, 'occurred_on'>[], today: string): Range {
  let from = today
  let to = today
  for (const tx of transactions) {
    if (tx.occurred_on < from) from = tx.occurred_on
    if (tx.occurred_on > to) to = tx.occurred_on
  }
  return { from, to }
}

function bucketOf(iso: string, granularity: Granularity): string {
  if (granularity === 'day') return iso
  if (granularity === 'month') return `${iso.slice(0, 7)}-01`
  const weekday = (new Date(toMs(iso)).getUTCDay() + 6) % 7 // segunda = 0
  return addDays(iso, -weekday)
}

function nextBucket(key: string, granularity: Granularity): string {
  if (granularity === 'day') return addDays(key, 1)
  if (granularity === 'week') return addDays(key, 7)
  const [y, m] = key.split('-').map(Number)
  return fromMs(Date.UTC(y, m, 1))
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export function shortDay(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}

function bucketLabel(key: string, granularity: Granularity): { label: string; title: string } {
  if (granularity === 'month') {
    const label = `${MONTHS[Number(key.slice(5, 7)) - 1]}/${key.slice(2, 4)}`
    return { label, title: label }
  }
  const label = shortDay(key)
  return { label, title: granularity === 'week' ? `Semana de ${label}` : label }
}

export type FlowBucket = {
  key: string
  label: string
  /** Texto completo para tooltip e tabela ("Semana de 07/12"). */
  title: string
  inflow: number
  outflow: number
  net: number
}

/** Entradas e saídas do período, um ponto por dia/semana/mês, incluindo os vazios. */
export function cashFlowSeries(
  transactions: Move[],
  range: Range,
  granularity: Granularity = granularityFor(range),
): FlowBucket[] {
  const sums = new Map<string, { inflow: number; outflow: number }>()
  for (const tx of transactions) {
    if (tx.transfer_id || tx.occurred_on < range.from || tx.occurred_on > range.to) continue
    const key = bucketOf(tx.occurred_on, granularity)
    const sum = sums.get(key) ?? { inflow: 0, outflow: 0 }
    if (tx.direction === 'in') sum.inflow += tx.amount
    else sum.outflow += tx.amount
    sums.set(key, sum)
  }
  const buckets: FlowBucket[] = []
  const last = bucketOf(range.to, granularity)
  for (
    let key = bucketOf(range.from, granularity);
    key <= last;
    key = nextBucket(key, granularity)
  ) {
    const sum = sums.get(key) ?? { inflow: 0, outflow: 0 }
    buckets.push({
      key,
      ...bucketLabel(key, granularity),
      inflow: cents(sum.inflow),
      outflow: cents(sum.outflow),
      net: cents(sum.inflow - sum.outflow),
    })
  }
  return buckets
}

export function flowTotals(transactions: Move[], range: Range) {
  let inflow = 0
  let outflow = 0
  for (const tx of transactions) {
    if (tx.transfer_id || tx.occurred_on < range.from || tx.occurred_on > range.to) continue
    if (tx.direction === 'in') inflow += tx.amount
    else outflow += tx.amount
  }
  return { inflow: cents(inflow), outflow: cents(outflow), result: cents(inflow - outflow) }
}

/**
 * Período de comparação: mês(es) cheio(s) compara com o(s) mês(es) anterior(es); qualquer outro
 * intervalo, com o mesmo número de dias logo antes.
 */
export function previousRange(range: Range): Range {
  const [fy, fm, fd] = range.from.split('-').map(Number)
  const [ty, tm, td] = range.to.split('-').map(Number)
  const lastDay = new Date(Date.UTC(ty, tm, 0)).getUTCDate()
  if (fd === 1 && td === lastDay) {
    const months = (ty - fy) * 12 + (tm - fm) + 1
    return {
      from: fromMs(Date.UTC(fy, fm - 1 - months, 1)),
      to: fromMs(Date.UTC(fy, fm - 1, 0)),
    }
  }
  const days = daysBetween(range.from, range.to) + 1
  return { from: addDays(range.from, -days), to: addDays(range.from, -1) }
}

/** Variação em % sobre o período anterior; sem base (zero) não há o que comparar. */
export function variation(current: number, previous: number): number | null {
  if (!previous) return null
  return ((current - previous) / Math.abs(previous)) * 100
}

export type BalancePoint = { date: string; balance: number }

/**
 * Saldo somado das contas no fim de cada dia, de `from` até hoje. Parte do saldo atual e volta
 * desfazendo as movimentações, então fecha com o que a aba Contas & Caixas mostra.
 */
export function balanceHistory(
  currentBalance: number,
  transactions: Pick<Move, 'direction' | 'amount' | 'occurred_on'>[],
  from: string,
  today: string,
): BalancePoint[] {
  const net = new Map<string, number>()
  let balance = currentBalance
  for (const tx of transactions) {
    const signed = tx.direction === 'in' ? tx.amount : -tx.amount
    // O saldo das contas já inclui o que foi lançado com data futura: tira para chegar em hoje.
    if (tx.occurred_on > today) balance -= signed
    else net.set(tx.occurred_on, (net.get(tx.occurred_on) ?? 0) + signed)
  }
  const points: BalancePoint[] = []
  for (let date = today; date >= from; date = addDays(date, -1)) {
    points.push({ date, balance: cents(balance) })
    balance -= net.get(date) ?? 0
  }
  return points.reverse()
}

export type ProjectionPoint = BalancePoint & { inflow: number; outflow: number }
export type Projection = {
  /** Começa em hoje (saldo real) e segue um ponto por dia. */
  points: ProjectionPoint[]
  /** Primeiro dia em que o saldo previsto fica abaixo de zero. */
  firstNegative: string | null
  lowest: BalancePoint
  end: number
}

/**
 * Saldo previsto: o de hoje mais as contas em aberto, cada uma na data de vencimento. O que já
 * venceu (ou vence hoje) conta a partir de amanhã — é o mais cedo que ainda pode acontecer.
 */
export function projectBalance(
  startBalance: number,
  entries: Entry[],
  today: string,
  days: number,
): Projection {
  const end = addDays(today, days)
  const tomorrow = addDays(today, 1)
  const byDay = new Map<string, { inflow: number; outflow: number }>()
  for (const entry of entries) {
    const open = entryOpenAmount(entry)
    if (open <= 0) continue
    const date = entry.due_date <= today ? tomorrow : entry.due_date
    if (date > end) continue
    const sum = byDay.get(date) ?? { inflow: 0, outflow: 0 }
    if (entry.direction === 'receivable') sum.inflow += open
    else sum.outflow += open
    byDay.set(date, sum)
  }
  let balance = startBalance
  const points: ProjectionPoint[] = [
    { date: today, balance: cents(balance), inflow: 0, outflow: 0 },
  ]
  let firstNegative: string | null = null
  let lowest: BalancePoint = points[0]
  for (let date = tomorrow; date <= end; date = addDays(date, 1)) {
    const sum = byDay.get(date) ?? { inflow: 0, outflow: 0 }
    balance += sum.inflow - sum.outflow
    const point = {
      date,
      balance: cents(balance),
      inflow: cents(sum.inflow),
      outflow: cents(sum.outflow),
    }
    points.push(point)
    if (point.balance < lowest.balance) lowest = point
    if (firstNegative == null && point.balance < 0) firstNegative = date
  }
  return { points, firstNegative, lowest, end: cents(balance) }
}

export const AGING_BUCKETS = [
  { key: 'current', label: 'A vencer' },
  { key: 'd30', label: '1 a 30 dias' },
  { key: 'd60', label: '31 a 60 dias' },
  { key: 'over', label: 'Mais de 60 dias' },
] as const
export type AgingKey = (typeof AGING_BUCKETS)[number]['key']
export type AgingRow = { key: AgingKey; label: string; amount: number; count: number }
export type Aging = { rows: AgingRow[]; total: number; overdue: number }

/** Contas em aberto de uma direção, por tempo de atraso. */
export function aging(entries: Entry[], direction: 'receivable' | 'payable', today: string): Aging {
  const rows: AgingRow[] = AGING_BUCKETS.map((bucket) => ({ ...bucket, amount: 0, count: 0 }))
  for (const entry of entries) {
    if (entry.direction !== direction) continue
    const open = entryOpenAmount(entry)
    if (open <= 0) continue
    const late = daysBetween(entry.due_date, today)
    const row = rows[late <= 0 ? 0 : late <= 30 ? 1 : late <= 60 ? 2 : 3]
    row.amount += open
    row.count += 1
  }
  for (const row of rows) row.amount = cents(row.amount)
  const total = cents(rows.reduce((sum, row) => sum + row.amount, 0))
  return { rows, total, overdue: cents(total - rows[0].amount) }
}

export type CategorySlice = { id: string; name: string; amount: number; share: number }

/** Ranking de categorias do período; o que passa de `top` vira "Outras". */
export function categoryBreakdown(
  transactions: Move[],
  categories: { id: string; name: string }[],
  direction: 'in' | 'out',
  range: Range,
  top = 5,
): CategorySlice[] {
  const sums = new Map<string, number>()
  for (const tx of transactions) {
    if (tx.transfer_id || tx.direction !== direction) continue
    if (tx.occurred_on < range.from || tx.occurred_on > range.to) continue
    const key = tx.category_id ?? 'none'
    sums.set(key, (sums.get(key) ?? 0) + tx.amount)
  }
  const total = [...sums.values()].reduce((sum, value) => sum + value, 0)
  if (total <= 0) return []
  const ranked = [...sums.entries()]
    .map(([id, amount]) => ({
      id,
      name: id === 'none' ? 'Sem categoria' : (categories.find((c) => c.id === id)?.name ?? '—'),
      amount,
    }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
  const head = ranked.slice(0, top)
  const rest = ranked.slice(top)
  if (rest.length === 1) head.push(rest[0])
  else if (rest.length > 1) {
    head.push({ id: 'other', name: 'Outras', amount: rest.reduce((sum, r) => sum + r.amount, 0) })
  }
  return head.map((slice) => ({
    ...slice,
    amount: cents(slice.amount),
    share: slice.amount / total,
  }))
}

/** Contas em aberto que vencem de hoje até `days` dias à frente, da mais próxima à mais distante. */
export function dueSoon<T extends Entry>(entries: T[], today: string, days = 7): T[] {
  const limit = addDays(today, days)
  return entries
    .filter((e) => entryOpenAmount(e) > 0 && e.due_date >= today && e.due_date <= limit)
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || entryOpenAmount(b) - entryOpenAmount(a))
}

/** Contas vencidas e ainda abertas, da mais antiga para a mais recente. */
export function overdueEntries<T extends Entry>(entries: T[], today: string): T[] {
  return entries
    .filter((e) => entryOpenAmount(e) > 0 && e.due_date < today)
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || entryOpenAmount(b) - entryOpenAmount(a))
}
