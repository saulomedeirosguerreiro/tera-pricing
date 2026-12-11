import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react'
import { Button } from '../../../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../../../components/EmptyState'
import { Icon } from '../../../components/icons'
import { Card, CardHeader } from '../../../components/ui/Card'
import { Delta, KpiCard } from '../../../components/ui/KpiCard'
import { Segmented } from '../../../components/ui/Segmented'
import {
  financeKeys,
  listEntries,
  listTransactions,
  type FinancialEntry,
} from '../../../lib/api/finance'
import {
  addDays,
  aging,
  balanceHistory,
  cashFlowSeries,
  categoryBreakdown,
  daysBetween,
  dueSoon,
  flowTotals,
  granularityFor,
  overdueEntries,
  previousRange,
  projectBalance,
  shortDay,
  spanOf,
  variation,
} from '../../../lib/finance/cashflow'
import { dateBR } from '../../../lib/finance/export'
import { money } from '../../../lib/format'
import { todayIso } from '../../../lib/quotes/commissionReport'
import { useIsTablet } from '../../../lib/useBreakpoint'
import { SettleSheet } from '../EntrySheets'
import { initialPeriod, rangeOf, useFinanceLookups } from '../financeHelpers'
import { PeriodFilter, Stat, StatStrip } from '../financeShared'
import { AccountBalances, AgingCard, CategoryRanking, DueList, LegendKey } from './Breakdowns'
import { SERIES } from './chartTheme'
import type { BalanceRow } from './OverviewCharts'

// Os gráficos (Recharts) só são baixados quando a visão geral abre.
const CashFlowChart = lazy(() =>
  import('./OverviewCharts').then((m) => ({ default: m.CashFlowChart })),
)
const BalanceChart = lazy(() =>
  import('./OverviewCharts').then((m) => ({ default: m.BalanceChart })),
)

type Horizon = '30' | '60' | '90'
const HORIZONS: { value: Horizon; label: string }[] = [
  { value: '30', label: '30 dias' },
  { value: '60', label: '60 dias' },
  { value: '90', label: '90 dias' },
]
const HISTORY_DAYS = 30
const MAX_NARROW_DAYS = 14
const CATEGORY_SIDES: { value: 'out' | 'in'; label: string }[] = [
  { value: 'out', label: 'Saídas' },
  { value: 'in', label: 'Entradas' },
]
const GRANULARITY_LABEL = { day: 'por dia', week: 'por semana', month: 'por mês' }

/** O gráfico é a leitura visual; quem usa leitor de tela recebe a tabela logo abaixo dele. */
function ChartFrame({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden="true" className="h-[260px] w-full">
      <Suspense fallback={<div className="h-full w-full animate-pulse rounded-xl bg-subtle" />}>
        {children}
      </Suspense>
    </div>
  )
}

type Props = { orgId: string; onOpenTab: (tab: 'entries' | 'transactions') => void }

/** Visão geral: como está o caixa agora, o que aconteceu no período e o que vem pela frente. */
export function OverviewTab({ orgId, onOpenTab }: Props) {
  const transactionsQuery = useQuery({
    queryKey: financeKeys.transactions(orgId),
    queryFn: () => listTransactions(orgId),
  })
  const entriesQuery = useQuery({
    queryKey: financeKeys.entries(orgId),
    queryFn: () => listEntries(orgId),
  })
  const { accounts: accountsQuery, categories: categoriesQuery } = useFinanceLookups(orgId)
  const [period, setPeriod] = useState(initialPeriod)
  const [horizon, setHorizon] = useState<Horizon>('30')
  const [settling, setSettling] = useState<FinancialEntry | null>(null)
  const [categorySide, setCategorySide] = useState<'out' | 'in'>('out')
  const roomy = useIsTablet()

  const today = todayIso()
  const picked = rangeOf(period)
  const transactions = useMemo(() => transactionsQuery.data ?? [], [transactionsQuery.data])
  const entries = useMemo(() => entriesQuery.data ?? [], [entriesQuery.data])
  const allAccounts = useMemo(() => accountsQuery.data ?? [], [accountsQuery.data])
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data])

  const view = useMemo(() => {
    const range = picked ?? spanOf(transactions, today)
    const accounts = allAccounts.filter((account) => account.archived_at == null)
    const activeIds = new Set(accounts.map((account) => account.id))
    const balance =
      Math.round(accounts.reduce((sum, account) => sum + account.balance, 0) * 100) / 100
    // Tela estreita: mais de 14 barras por dia ficam ilegíveis, então o mês vira semanas.
    const natural = granularityFor(range)
    const granularity =
      !roomy && natural === 'day' && daysBetween(range.from, range.to) + 1 > MAX_NARROW_DAYS
        ? 'week'
        : natural
    const history = balanceHistory(
      balance,
      transactions.filter((tx) => activeIds.has(tx.account_id)),
      addDays(today, -HISTORY_DAYS),
      today,
    )
    const projection = projectBalance(balance, entries, today, Number(horizon))
    const balanceRows: BalanceRow[] = [
      ...history.map((point) => ({
        date: point.date,
        label: shortDay(point.date),
        actual: point.balance,
        // Hoje pertence às duas linhas: é onde a prevista começa.
        projected: point.date === today ? point.balance : null,
      })),
      ...projection.points.slice(1).map((point) => ({
        date: point.date,
        label: shortDay(point.date),
        actual: null,
        projected: point.balance,
      })),
    ]
    return {
      range,
      accounts,
      balance,
      totals: flowTotals(transactions, range),
      previous: picked ? flowTotals(transactions, previousRange(picked)) : null,
      granularity,
      flow: cashFlowSeries(transactions, range, granularity),
      projection,
      balanceRows,
      outByCategory: categoryBreakdown(transactions, categories, 'out', range),
      inByCategory: categoryBreakdown(transactions, categories, 'in', range),
      receivable: aging(entries, 'receivable', today),
      payable: aging(entries, 'payable', today),
      soon: dueSoon(entries, today),
      late: overdueEntries(entries, today),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    transactions,
    entries,
    allAccounts,
    categories,
    picked?.from,
    picked?.to,
    horizon,
    today,
    roomy,
  ])

  if (transactionsQuery.isPending || entriesQuery.isPending || accountsQuery.isPending) {
    return <LoadingBlock />
  }
  if (transactionsQuery.isError || entriesQuery.isError || accountsQuery.isError) {
    return (
      <ErrorState
        onRetry={() => {
          void transactionsQuery.refetch()
          void entriesQuery.refetch()
          void accountsQuery.refetch()
        }}
      />
    )
  }
  if (transactions.length === 0 && entries.length === 0) {
    return (
      <EmptyState
        icon="wallet"
        title="Ainda não há nada para mostrar"
        description="Lance uma entrada, uma saída ou uma conta a pagar ou a receber: a visão geral se monta sozinha a partir delas."
        action={
          <>
            <Button onClick={() => onOpenTab('transactions')}>
              <Icon name="plus" size={16} />
              Lançar movimentação
            </Button>
            <Button variant="secondary" onClick={() => onOpenTab('entries')}>
              Nova conta a pagar ou receber
            </Button>
          </>
        }
      />
    )
  }

  const { totals, previous, projection } = view
  const versus = (current: number, before: number | undefined, invert = false) =>
    previous ? (
      <>
        <Delta value={variation(current, before ?? 0)} invert={invert} />
        <span className="text-muted">vs. período anterior</span>
      </>
    ) : undefined
  const horizonEnd = addDays(today, Number(horizon))
  const categoryToggle = roomy ? undefined : (
    <Segmented
      label="Categorias"
      options={CATEGORY_SIDES}
      value={categorySide}
      onChange={setCategorySide}
      tone="light"
    />
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <PeriodFilter label="Período" state={period} onChange={setPeriod} />
      </div>

      <section
        aria-label="Indicadores"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4 max-sm:[&>*:first-child]:col-span-2 max-sm:[&>*:last-child]:col-span-2"
      >
        <KpiCard
          dark
          label="Saldo em contas"
          value={money(view.balance)}
          footer={
            <span className="text-on-dark-2">
              {view.accounts.length === 1
                ? '1 conta ativa'
                : `${view.accounts.length} contas ativas`}
            </span>
          }
        />
        <KpiCard
          label="Entradas no período"
          value={money(totals.inflow)}
          footer={versus(totals.inflow, previous?.inflow)}
        />
        <KpiCard
          label="Saídas no período"
          value={money(totals.outflow)}
          footer={versus(totals.outflow, previous?.outflow, true)}
        />
        <KpiCard
          label="Resultado do período"
          value={money(totals.result)}
          footer={versus(totals.result, previous?.result)}
        />
      </section>

      <StatStrip>
        <Stat label="A receber em aberto" value={money(view.receivable.total)} />
        <Stat label="A pagar em aberto" value={money(view.payable.total)} />
        <Stat
          label="A receber em atraso"
          value={money(view.receivable.overdue)}
          tone={view.receivable.overdue > 0 ? 'warn' : undefined}
        />
        <Stat
          label="A pagar em atraso"
          value={money(view.payable.overdue)}
          tone={view.payable.overdue > 0 ? 'bad' : undefined}
        />
      </StatStrip>

      <section aria-label="Precisa de atenção" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DueList
          title="Em atraso"
          subtitle="Contas vencidas ainda em aberto, da mais antiga para a mais recente"
          entries={view.late}
          today={today}
          empty="Nenhuma conta em atraso."
          onSettle={setSettling}
          onSeeAll={() => onOpenTab('entries')}
        />
        <DueList
          title="Próximos 7 dias"
          subtitle="Contas que vencem de hoje até a semana que vem"
          entries={view.soon}
          today={today}
          empty="Nada vence nos próximos 7 dias."
          onSettle={setSettling}
          onSeeAll={() => onOpenTab('entries')}
        />
      </section>

      <Card className="p-5">
        <CardHeader
          title="Fluxo de caixa"
          subtitle={`Entradas e saídas ${GRANULARITY_LABEL[view.granularity]}, de ${dateBR(view.range.from)} a ${dateBR(view.range.to)}. Transferências entre contas não entram.`}
        />
        {totals.inflow === 0 && totals.outflow === 0 ? (
          <p className="py-12 text-center text-sm text-muted">
            Nenhuma movimentação neste período.
          </p>
        ) : (
          <>
            <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1">
              <LegendKey color={SERIES.inflow} label="Entradas" />
              <LegendKey color={SERIES.outflow} label="Saídas" />
            </div>
            <ChartFrame>
              <CashFlowChart data={view.flow} />
            </ChartFrame>
            <div className="sr-only">
              <table>
                <caption>Fluxo de caixa {GRANULARITY_LABEL[view.granularity]}</caption>
                <thead>
                  <tr>
                    <th scope="col">Período</th>
                    <th scope="col">Entradas</th>
                    <th scope="col">Saídas</th>
                    <th scope="col">Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {view.flow.map((bucket) => (
                    <tr key={bucket.key}>
                      <th scope="row">{bucket.title}</th>
                      <td>{money(bucket.inflow)}</td>
                      <td>{money(bucket.outflow)}</td>
                      <td>{money(bucket.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      <Card className="p-5">
        <CardHeader
          title="Saldo e projeção"
          subtitle="Saldo das contas nos últimos 30 dias e o previsto com as contas em aberto, cada uma no vencimento. As já vencidas contam a partir de amanhã."
        />
        <div className="mb-4">
          <Segmented
            label="Horizonte da projeção"
            options={HORIZONS}
            value={horizon}
            onChange={setHorizon}
            tone="light"
          />
        </div>
        <dl className="mb-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3 max-sm:[&>*:last-child]:col-span-2">
          <div>
            <dt className="text-[13px] text-muted">Saldo hoje</dt>
            <dd className="font-display text-lg font-bold text-ink">{money(view.balance)}</dd>
          </div>
          <div>
            <dt className="text-[13px] text-muted">Previsto em {dateBR(horizonEnd)}</dt>
            <dd
              className={`font-display text-lg font-bold ${projection.end < 0 ? 'text-danger' : 'text-ink'}`}
            >
              {money(projection.end)}
            </dd>
          </div>
          <div>
            <dt className="text-[13px] text-muted">
              Menor saldo previsto ({dateBR(projection.lowest.date)})
            </dt>
            <dd
              className={`font-display text-lg font-bold ${projection.lowest.balance < 0 ? 'text-danger' : 'text-ink'}`}
            >
              {money(projection.lowest.balance)}
            </dd>
          </div>
        </dl>
        {projection.firstNegative ? (
          <p
            role="status"
            className="mb-3 flex items-center gap-2 rounded-xl border border-bad-line bg-bad-surface px-3 py-2 text-sm text-danger"
          >
            <Icon name="alert" size={16} />
            Pela previsão, o saldo fica negativo em {dateBR(projection.firstNegative)}.
          </p>
        ) : null}
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1">
          <LegendKey color={SERIES.balance} label="Realizado" />
          <LegendKey color={SERIES.balance} label="Previsto" dashed />
        </div>
        <ChartFrame>
          <BalanceChart
            data={view.balanceRows}
            today={today}
            firstNegative={projection.firstNegative}
          />
        </ChartFrame>
        <div className="sr-only">
          <table>
            <caption>Saldo realizado e previsto por dia</caption>
            <thead>
              <tr>
                <th scope="col">Dia</th>
                <th scope="col">Saldo</th>
                <th scope="col">Tipo</th>
              </tr>
            </thead>
            <tbody>
              {view.balanceRows.map((row) => (
                <tr key={row.date}>
                  <th scope="row">{dateBR(row.date)}</th>
                  <td>{money(row.actual ?? row.projected)}</td>
                  <td>{row.actual != null ? 'Realizado' : 'Previsto'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {roomy || categorySide === 'out' ? (
          <CategoryRanking
            title="Saídas por categoria"
            subtitle="Para onde o dinheiro foi no período"
            slices={view.outByCategory}
            color={SERIES.outflow}
            empty="Nenhuma saída neste período."
            toolbar={categoryToggle}
          />
        ) : null}
        {roomy || categorySide === 'in' ? (
          <CategoryRanking
            title="Entradas por categoria"
            subtitle="De onde o dinheiro veio no período"
            slices={view.inByCategory}
            color={SERIES.inflow}
            empty="Nenhuma entrada neste período."
            toolbar={categoryToggle}
          />
        ) : null}
        <AccountBalances accounts={view.accounts} total={view.balance} color={SERIES.balance} />
        <AgingCard
          receivable={view.receivable}
          payable={view.payable}
          colors={{ receivable: SERIES.inflow, payable: SERIES.outflow }}
        />
      </div>

      {settling ? (
        <SettleSheet
          orgId={orgId}
          entry={settling}
          accounts={allAccounts}
          onClose={() => setSettling(null)}
        />
      ) : null}
    </div>
  )
}
