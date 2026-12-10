import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { canSeeCosts } from '../../components/layout/nav'
import { customerImageUrls, listCustomers } from '../../lib/api/customers'
import { calculateQuoteTiers } from '../../lib/api/pricing'
import { listProducts } from '../../lib/api/products'
import {
  listQuoteItemCosts,
  listQuoteItemLinesByQuotes,
  listQuoteItemTotalsByQuote,
  listQuotes,
  type Quote,
} from '../../lib/api/quotes'
import {
  PERIOD_DAYS,
  averageTicket,
  budgetedTotal,
  conversion,
  deltaPercent,
  deltaPoints,
  docsInPeriod,
  machineDays,
  occupancy,
  periodMargin,
  withDocumentDiscounts,
  periodRanges,
  quantitiesByProduct,
  topProducts,
  weeklySeries,
  type MarginBasis,
  type PeriodKey,
  type TierDays,
  type TopProduct,
  type WeekPoint,
} from '../../lib/dashboard/metrics'
import { useOrg } from '../../lib/org/OrgProvider'
import { freightAmount, quoteDiscount, quoteTotal } from '../../lib/quotes/totals'

const RECENT_COUNT = 5

/** Total sem o frete: o que conta para a margem (o frete é repasse, não receita). */
function netTotalFor(quote: Quote, itemTotals: number[], defaultModelRate: number): number {
  return quoteTotal(
    itemTotals,
    {
      on: quote.modeling_on,
      mode: quote.modeling_mode === 'fixed' ? 'fixed' : 'hours',
      hours: quote.modeling_hours,
      rate: quote.modeling_rate,
      fixed: quote.modeling_fixed,
    },
    defaultModelRate,
    quoteDiscount(quote),
  )
}

function totalFor(quote: Quote, itemTotals: number[], defaultModelRate: number): number {
  return netTotalFor(quote, itemTotals, defaultModelRate) + freightAmount(quote)
}

async function fetchTiers(
  quantities: Record<string, number[]>,
): Promise<Record<string, TierDays[]>> {
  const entries = Object.entries(quantities)
  const results = await Promise.allSettled(
    entries.map(([productId, list]) => calculateQuoteTiers(productId, list)),
  )
  const tiers: Record<string, TierDays[]> = {}
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') tiers[entries[index][0]] = result.value
  })
  return tiers
}

export type RecentQuote = {
  quote: Quote
  total: number
  units: number | null
  /** Foto/logo atual do cliente no cadastro, quando houver. */
  imageUrl: string | null
}

export type DashboardData = {
  isLoading: boolean
  isError: boolean
  retry: () => void
  quotes: Quote[]
  budgeted: { value: number; delta: number | null }
  conversion: { rate: number | null; accepted: number; decided: number; delta: number | null }
  ticket: { value: number | null; delta: number | null }
  margin: { value: number | null; delta: number | null; basis: MarginBasis; loading: boolean }
  occupancy: { fraction: number | null; days: number }
  weeks: WeekPoint[]
  recent: RecentQuote[]
  top: { items: TopProduct[]; loading: boolean }
  showCosts: boolean
}

/** Carrega e agrega tudo o que o painel mostra para o período escolhido. */
export function useDashboardData(period: PeriodKey, now: Date): DashboardData {
  const { activeMembership } = useOrg()
  const org = activeMembership?.organization
  const orgId = org?.id
  const showCosts = canSeeCosts(activeMembership?.role)
  const defaultModelRate = org?.default_model_rate ?? 0
  const enabled = !!org

  const productsQuery = useQuery({
    queryKey: ['products', orgId],
    queryFn: () => listProducts(orgId!),
    enabled,
  })
  const customersQuery = useQuery({
    queryKey: ['customers', orgId],
    queryFn: () => listCustomers(orgId!),
    enabled,
  })
  const quotesQuery = useQuery({
    queryKey: ['quotes', orgId],
    queryFn: () => listQuotes(orgId!),
    enabled,
  })
  const quotes = useMemo(() => quotesQuery.data ?? [], [quotesQuery.data])
  const quoteIds = useMemo(() => quotes.map((q) => q.id), [quotes])
  const itemTotalsQuery = useQuery({
    queryKey: ['quote-item-totals', orgId, quoteIds],
    queryFn: () => listQuoteItemTotalsByQuote(quoteIds),
    enabled: enabled && quoteIds.length > 0,
  })

  const totals = useMemo(() => {
    const byQuote = itemTotalsQuery.data ?? {}
    return Object.fromEntries(
      quotes.map((q) => [q.id, totalFor(q, byQuote[q.id] ?? [], defaultModelRate)]),
    )
  }, [quotes, itemTotalsQuery.data, defaultModelRate])

  // Desconto do documento: fator total ÷ subtotal, para a margem não ignorar o desconto.
  const discountFactors = useMemo(() => {
    const byQuote = itemTotalsQuery.data ?? {}
    const factors: Record<string, number> = {}
    for (const q of quotes) {
      if (!quoteDiscount(q)) continue
      const itemTotals = byQuote[q.id] ?? []
      const subtotal = netTotalFor(
        { ...q, discount_kind: null, discount_value: null },
        itemTotals,
        defaultModelRate,
      )
      if (subtotal > 0) factors[q.id] = netTotalFor(q, itemTotals, defaultModelRate) / subtotal
    }
    return factors
  }, [quotes, itemTotalsQuery.data, defaultModelRate])

  const days = PERIOD_DAYS[period]
  const currentDocs = useMemo(
    () => docsInPeriod(quotes, periodRanges(days, now).current, true),
    [quotes, days, now],
  )
  const previousDocs = useMemo(
    () => docsInPeriod(quotes, periodRanges(days, now).previous),
    [quotes, days, now],
  )
  const recentQuotes = useMemo(() => quotes.slice(0, RECENT_COUNT), [quotes])
  const customerImages = useMemo(
    () => customerImageUrls(customersQuery.data),
    [customersQuery.data],
  )

  const costIds = useMemo(
    () => [...currentDocs, ...previousDocs].map((d) => d.id),
    [currentDocs, previousDocs],
  )
  const costsQuery = useQuery({
    queryKey: ['dashboard-costs', orgId, costIds],
    queryFn: () => listQuoteItemCosts(costIds),
    enabled: enabled && showCosts && costIds.length > 0,
  })

  const lineIds = useMemo(
    () => [...new Set([...currentDocs, ...recentQuotes].map((d) => d.id))],
    [currentDocs, recentQuotes],
  )
  const linesQuery = useQuery({
    queryKey: ['dashboard-lines', orgId, lineIds],
    queryFn: () => listQuoteItemLinesByQuotes(lineIds),
    enabled: enabled && lineIds.length > 0,
  })

  const currentIds = useMemo(() => new Set(currentDocs.map((d) => d.id)), [currentDocs])
  const currentLines = useMemo(
    () => (linesQuery.data ?? []).filter((l) => currentIds.has(l.quote_id)),
    [linesQuery.data, currentIds],
  )
  const acceptedIds = useMemo(
    () => new Set(currentDocs.filter((d) => d.status === 'accepted').map((d) => d.id)),
    [currentDocs],
  )
  const acceptedLines = useMemo(
    () => currentLines.filter((l) => acceptedIds.has(l.quote_id)),
    [currentLines, acceptedIds],
  )
  const tierQuantities = useMemo(() => quantitiesByProduct(acceptedLines), [acceptedLines])
  const tiersQuery = useQuery({
    queryKey: ['dashboard-tiers', orgId, tierQuantities],
    queryFn: () => fetchTiers(tierQuantities),
    enabled: enabled && Object.keys(tierQuantities).length > 0,
  })

  const costs = withDocumentDiscounts(costsQuery.data ?? [], discountFactors)
  const currentConversion = conversion(currentDocs)
  const previousConversion = conversion(previousDocs)
  const currentMargin = periodMargin(currentDocs, costs)
  const previousMargin = periodMargin(previousDocs, costs)
  const currentBudgeted = budgetedTotal(currentDocs, totals)
  const previousBudgeted = budgetedTotal(previousDocs, totals)
  const currentTicket = averageTicket(currentDocs, totals)
  const previousTicket = averageTicket(previousDocs, totals)

  const hasAccepted = acceptedIds.size > 0
  const occupancyReady = !hasAccepted || (linesQuery.isSuccess && tiersQuery.isSuccess)
  const occupiedDays = hasAccepted ? machineDays(acceptedLines, tiersQuery.data ?? {}) : 0

  const unitsByQuote = new Map<string, number>()
  for (const line of linesQuery.data ?? [])
    unitsByQuote.set(line.quote_id, (unitsByQuote.get(line.quote_id) ?? 0) + line.quantity)

  const currentCosts = costs.filter((c) => currentIds.has(c.quote_id))
  const topLines = currentLines.map((l) => ({
    quote_id: l.quote_id,
    product_id: l.product_id,
    product_name: l.product_name_snapshot,
    quantity: l.quantity,
  }))

  const queries = [productsQuery, customersQuery, quotesQuery]
  const totalsLoading = itemTotalsQuery.isLoading
  return {
    isLoading: totalsLoading || queries.some((q) => q.isLoading),
    isError: queries.some((q) => q.isError),
    retry: () => queries.forEach((q) => void q.refetch()),
    quotes,
    budgeted: { value: currentBudgeted, delta: deltaPercent(currentBudgeted, previousBudgeted) },
    conversion: {
      ...currentConversion,
      delta: deltaPoints(currentConversion.rate, previousConversion.rate),
    },
    ticket: {
      value: currentTicket,
      delta: currentTicket == null ? null : deltaPercent(currentTicket, previousTicket),
    },
    margin: {
      value: currentMargin.margin,
      delta: deltaPoints(currentMargin.margin, previousMargin.margin),
      basis: currentMargin.basis,
      loading: showCosts && costIds.length > 0 && !costsQuery.isSuccess && !costsQuery.isError,
    },
    occupancy: {
      fraction: occupancyReady ? occupancy(occupiedDays, days) : null,
      days: occupiedDays,
    },
    weeks: weeklySeries(quotes, totals, now),
    recent: recentQuotes.map((quote) => ({
      quote,
      total: totals[quote.id] ?? 0,
      units: linesQuery.isSuccess ? (unitsByQuote.get(quote.id) ?? 0) : null,
      imageUrl: (quote.customer_id && customerImages.get(quote.customer_id)) || null,
    })),
    top: {
      items: topProducts(topLines, showCosts ? currentCosts : null),
      loading: linesQuery.isLoading || (showCosts && costsQuery.isLoading),
    },
    showCosts,
  }
}
