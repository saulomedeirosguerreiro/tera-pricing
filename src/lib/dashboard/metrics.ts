/** Métricas puras do painel: recebem dados já carregados e não tocam em rede nem em relógio. */

const DAY_MS = 86_400_000

export type PeriodKey = '7d' | '30d' | '90d' | '365d'

export const PERIOD_DAYS: Record<PeriodKey, number> = { '7d': 7, '30d': 30, '90d': 90, '365d': 365 }

export type DateRange = { start: Date; end: Date }

export type PeriodRanges = { current: DateRange; previous: DateRange }

/** Período atual = últimos N dias até `now`; o anterior tem o mesmo tamanho, logo antes. */
export function periodRanges(days: number, now: Date): PeriodRanges {
  const end = now
  const start = new Date(end.getTime() - days * DAY_MS)
  const previousStart = new Date(start.getTime() - days * DAY_MS)
  return { current: { start, end }, previous: { start: previousStart, end: start } }
}

export type DocLike = { id: string; status: string; created_at: string }

/** Início inclusivo, fim exclusivo — exceto quando o fim é o próprio `now` do período atual. */
export function inRange(iso: string, range: DateRange, endInclusive = false): boolean {
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return false
  const { start, end } = range
  return time >= start.getTime() && (endInclusive ? time <= end.getTime() : time < end.getTime())
}

export function docsInPeriod<T extends DocLike>(docs: T[], range: DateRange, endInclusive = false) {
  return docs.filter((doc) => inRange(doc.created_at, range, endInclusive))
}

/** Variação percentual; null quando não há base (anterior zero ou ausente). */
export function deltaPercent(current: number, previous: number | null): number | null {
  if (previous == null || !Number.isFinite(previous) || previous <= 0) return null
  return ((current - previous) / previous) * 100
}

/** Diferença em pontos percentuais entre duas frações (0,4 → 40%); null se faltar uma delas. */
export function deltaPoints(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null) return null
  return (current - previous) * 100
}

export function budgetedTotal(docs: DocLike[], totals: Record<string, number>): number {
  return docs.reduce((sum, doc) => sum + (totals[doc.id] ?? 0), 0)
}

const CONVERSION_DENOMINATOR = ['sent', 'accepted', 'rejected', 'expired', 'cancelled']

export type Conversion = { rate: number | null; accepted: number; decided: number }

/** aceitos ÷ (enviados + aceitos + rejeitados + expirados + cancelados); rascunhos ficam de fora. */
export function conversion(docs: DocLike[]): Conversion {
  const decided = docs.filter((doc) => CONVERSION_DENOMINATOR.includes(doc.status)).length
  const accepted = docs.filter((doc) => doc.status === 'accepted').length
  return { rate: decided === 0 ? null : accepted / decided, accepted, decided }
}

export function averageTicket(docs: DocLike[], totals: Record<string, number>): number | null {
  if (docs.length === 0) return null
  return budgetedTotal(docs, totals) / docs.length
}

export type CostLine = {
  quote_id: string
  product_id: string | null
  product_name: string
  quantity: number
  total: number
  unit_cost: number | null
}

/** Σ(total − custo×qtd) ÷ Σ total, ignorando itens sem custo. Fração; null sem base. */
export function marginOf(costs: CostLine[]): number | null {
  let revenue = 0
  let profit = 0
  for (const line of costs) {
    if (line.unit_cost == null) continue
    revenue += line.total
    profit += line.total - line.unit_cost * line.quantity
  }
  return revenue > 0 ? profit / revenue : null
}

/**
 * Reparte o desconto do documento entre os itens, na proporção do total de cada um: cada linha é
 * multiplicada pelo fator (total com desconto ÷ subtotal) do seu documento. Sem fator = 1.
 */
export function withDocumentDiscounts<T extends CostLine>(
  costs: T[],
  factorByQuote: Record<string, number>,
): T[] {
  return costs.map((line) => {
    const factor = factorByQuote[line.quote_id]
    return factor == null || factor === 1 ? line : { ...line, total: line.total * factor }
  })
}

export type MarginBasis = 'accepted' | 'all'

/** Margem dos aceitos do período; se não houver aceitos, de todos os documentos do período. */
export function periodMargin(
  docs: DocLike[],
  costs: CostLine[],
): { margin: number | null; basis: MarginBasis } {
  const accepted = docs.filter((doc) => doc.status === 'accepted')
  const basis: MarginBasis = accepted.length > 0 ? 'accepted' : 'all'
  const ids = new Set((basis === 'accepted' ? accepted : docs).map((doc) => doc.id))
  return { margin: marginOf(costs.filter((line) => ids.has(line.quote_id))), basis }
}

export type ProductLine = { quote_id: string; product_id: string | null; quantity: number }

/** Quantidades distintas por produto, para uma chamada de preço por produto. */
export function quantitiesByProduct(lines: ProductLine[]): Record<string, number[]> {
  const groups: Record<string, Set<number>> = {}
  for (const line of lines) {
    if (!line.product_id) continue
    ;(groups[line.product_id] ??= new Set()).add(line.quantity)
  }
  return Object.fromEntries(
    Object.entries(groups).map(([id, set]) => [id, [...set].sort((a, b) => a - b)]),
  )
}

export type TierDays = { quantity: number; days: number }

/** Dias de máquina: cada linha usa os dias da faixa da sua quantidade; sem faixa conhecida, ignora. */
export function machineDays(
  lines: ProductLine[],
  tiersByProduct: Record<string, TierDays[]>,
): number {
  let total = 0
  for (const line of lines) {
    if (!line.product_id) continue
    const tier = tiersByProduct[line.product_id]?.find((row) => row.quantity === line.quantity)
    if (tier && Number.isFinite(tier.days)) total += tier.days
  }
  return total
}

/** Fração real (pode passar de 1); a barra limita a 100%, o número mostra o valor verdadeiro. */
export function occupancy(days: number, periodDays: number): number {
  return periodDays > 0 ? days / periodDays : 0
}

export type WeekPoint = { label: string; weekStart: Date; budgeted: number; accepted: number }

/** Segunda-feira 00:00 (local) da semana de `date`. */
export function mondayOf(date: Date): Date {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const offset = (monday.getDay() + 6) % 7
  monday.setDate(monday.getDate() - offset)
  return monday
}

/** Número da semana ISO 8601. */
export function isoWeek(date: Date): number {
  const thursday = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  thursday.setDate(thursday.getDate() + 3 - ((thursday.getDay() + 6) % 7))
  const firstThursday = new Date(thursday.getFullYear(), 0, 4)
  firstThursday.setDate(firstThursday.getDate() + 3 - ((firstThursday.getDay() + 6) % 7))
  return 1 + Math.round((thursday.getTime() - firstThursday.getTime()) / (7 * DAY_MS))
}

/** Últimas `weeks` semanas (segunda a domingo), da mais antiga à semana de `now`. */
export function weeklySeries(
  docs: DocLike[],
  totals: Record<string, number>,
  now: Date,
  weeks = 8,
): WeekPoint[] {
  const currentMonday = mondayOf(now)
  const points: WeekPoint[] = []
  for (let i = weeks - 1; i >= 0; i--) {
    const weekStart = new Date(currentMonday)
    weekStart.setDate(weekStart.getDate() - i * 7)
    const weekEnd = new Date(weekStart)
    weekEnd.setDate(weekEnd.getDate() + 7)
    const inWeek = docsInPeriod(docs, { start: weekStart, end: weekEnd })
    points.push({
      label: `S${isoWeek(weekStart)}`,
      weekStart,
      budgeted: budgetedTotal(inWeek, totals),
      accepted: budgetedTotal(
        inWeek.filter((doc) => doc.status === 'accepted'),
        totals,
      ),
    })
  }
  return points
}

export type TopProduct = {
  key: string
  name: string
  units: number
  margin: number | null
  share: number
}

/** Mais orçados por unidades somadas; `costs` (opcional) habilita a margem por produto. */
export function topProducts(
  lines: (ProductLine & { product_name: string })[],
  costs: CostLine[] | null,
  limit = 5,
): TopProduct[] {
  const keyOf = (productId: string | null, name: string) => productId ?? `nome:${name}`
  const groups = new Map<string, { name: string; units: number }>()
  for (const line of lines) {
    const key = keyOf(line.product_id, line.product_name)
    const group = groups.get(key) ?? { name: line.product_name, units: 0 }
    group.units += line.quantity
    groups.set(key, group)
  }
  const ranked = [...groups.entries()]
    .sort((a, b) => b[1].units - a[1].units || a[1].name.localeCompare(b[1].name, 'pt-BR'))
    .slice(0, limit)
  const maxUnits = ranked[0]?.[1].units ?? 0
  return ranked.map(([key, group]) => ({
    key,
    name: group.name,
    units: group.units,
    share: maxUnits > 0 ? group.units / maxUnits : 0,
    margin: costs
      ? marginOf(costs.filter((line) => keyOf(line.product_id, line.product_name) === key))
      : null,
  }))
}

export function greeting(now: Date): string {
  const hour = now.getHours()
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

/** "hoje", "ontem", "N dias" ou a data (dd/mm) a partir de 30 dias. */
export function whenLabel(iso: string, now: Date): string {
  const created = new Date(iso)
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((startOf(now) - startOf(created)) / DAY_MS)
  if (days <= 0) return 'hoje'
  if (days === 1) return 'ontem'
  if (days < 30) return `${days} dias`
  return created.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}
