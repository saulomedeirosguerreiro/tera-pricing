import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../../components/EmptyState'
import { displayNameFromEmail } from '../../components/layout/nav'
import { Card, CardHeader } from '../../components/ui/Card'
import { Avatar } from '../../components/ui/Avatar'
import { Delta, KpiCard } from '../../components/ui/KpiCard'
import { PageBody, PageHeader } from '../../components/ui/PageHeader'
import { Segmented } from '../../components/ui/Segmented'
import { useAuth } from '../../lib/auth/AuthProvider'
import { PERIOD_DAYS, greeting, type PeriodKey } from '../../lib/dashboard/metrics'
import { money, percent } from '../../lib/format'
import { useOrg } from '../../lib/org/OrgProvider'
import { MiniBars, WeeklyChart } from './WeeklyChart'
import { OccupancyCard } from './OccupancyCard'
import { RecentQuotes } from './RecentQuotes'
import { TopProducts } from './TopProducts'
import { useDashboardData, type DashboardData } from './useDashboardData'
import { NotificationBell } from '../../components/layout/NotificationBell'

const DESKTOP_PERIODS: { value: PeriodKey; label: string }[] = [
  { value: '7d', label: '7 dias' },
  { value: '30d', label: '30 dias' },
  { value: '90d', label: 'Trimestre' },
  { value: '365d', label: 'Ano' },
]
const MOBILE_PERIODS = DESKTOP_PERIODS.filter((p) => p.value !== '90d')

const VS_PREVIOUS = <span className="text-muted">vs. período anterior</span>

export default function DashboardPage() {
  const { activeMembership } = useOrg()
  const { session } = useAuth()
  const navigate = useNavigate()
  const [period, setPeriod] = useState<PeriodKey>('30d')
  const [now] = useState(() => new Date())
  const data = useDashboardData(period, now)
  const org = activeMembership?.organization
  if (!org) return null

  const firstName = displayNameFromEmail(session?.user.email).split(' ')[0]
  const title = `${greeting(now)}, ${firstName}`
  const month = now.toLocaleDateString('pt-BR', { month: 'long' })

  if (data.isLoading) {
    return (
      <PageBody>
        <LoadingBlock />
      </PageBody>
    )
  }
  if (data.isError) {
    return (
      <PageBody>
        <ErrorState onRetry={data.retry} />
      </PageBody>
    )
  }
  if (data.quotes.length === 0) {
    return (
      <PageBody>
        <PageHeader title={title} subtitle={`Resumo da operação de ${month}`} />
        <EmptyState
          title={`Bem-vindo(a) à ${org.name}. Comece cadastrando um produto ou criando o primeiro orçamento.`}
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Button onClick={() => void navigate('/products/new')}>+ Novo produto</Button>
              <Button variant="secondary" onClick={() => void navigate('/quotes/new')}>
                + Novo orçamento
              </Button>
            </div>
          }
        />
      </PageBody>
    )
  }

  const periodOptions = period === '90d' ? DESKTOP_PERIODS : MOBILE_PERIODS
  const periodDays = PERIOD_DAYS[period]

  return (
    <PageBody>
      <header className="-mx-4 -mt-5 rounded-b-3xl bg-ink px-4 pt-4 pb-16 text-white sm:-mx-8 sm:-mt-7 sm:px-8 lg:hidden">
        <div className="flex items-center gap-3">
          <Avatar name={org.name} shape="rounded" size={44} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] text-on-dark-2">{org.name}</p>
            <h1 className="font-display text-[28px] leading-[1.15] font-bold tracking-tight">
              {title}
            </h1>
          </div>
          <NotificationBell mode="sheet" tone="dark" />
        </div>
        <Segmented
          label="Período"
          tone="mint"
          size="lg"
          options={periodOptions}
          value={period}
          onChange={setPeriod}
          className="mt-4 w-full"
        />
      </header>

      <div className="hidden lg:block">
        <PageHeader
          title={title}
          subtitle={`Resumo da operação de ${month}`}
          actions={
            <Segmented
              label="Período"
              options={DESKTOP_PERIODS}
              value={period}
              onChange={setPeriod}
            />
          }
        />
      </div>

      <section
        aria-label="Orçado no período"
        className="relative -mt-12 mb-2 rounded-2xl bg-white p-4 shadow-float lg:hidden"
      >
        <p className="text-[13px] text-muted">Orçado no período</p>
        <p className="my-1 font-display text-4xl leading-[1.1] font-bold tracking-tight text-ink">
          {money(data.budgeted.value)}
        </p>
        <p className="flex flex-wrap items-center gap-1.5 text-[13px]">
          <Delta value={data.budgeted.delta} />
          {VS_PREVIOUS}
        </p>
        <MiniBars weeks={data.weeks} />
      </section>

      <section aria-label="Indicadores" className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-4">
        <div className="hidden lg:block">
          <KpiCard
            label="Orçado no período"
            value={money(data.budgeted.value)}
            footer={
              <>
                <Delta value={data.budgeted.delta} />
                {VS_PREVIOUS}
              </>
            }
          />
        </div>
        <MarginOrTicket data={data} />
        <KpiCard
          label="Taxa de conversão"
          value={percent(data.conversion.rate)}
          footer={
            <>
              <Delta value={data.conversion.delta} suffix=" p.p." />
              <span className="text-muted">
                {data.conversion.accepted} de {data.conversion.decided} orçamentos
              </span>
            </>
          }
        />
        <OccupancyCard
          fraction={data.occupancy.fraction}
          days={data.occupancy.days}
          periodDays={periodDays}
        />
      </section>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="hidden p-5 lg:col-span-2 lg:block">
          <CardHeader
            title="Orçado x aceito por semana"
            action={
              <div className="flex gap-4 text-xs text-muted">
                <LegendItem color="bg-dash" label="Orçado" />
                <LegendItem color="bg-ink" label="Aceito" />
              </div>
            }
          />
          <WeeklyChart weeks={data.weeks} />
        </Card>
        <div className="lg:row-span-2">
          <RecentQuotes items={data.recent} now={now} />
        </div>
        <div className="hidden lg:col-span-2 lg:block">
          <TopProducts
            items={data.top.items}
            showMargin={data.showCosts}
            loading={data.top.loading}
          />
        </div>
      </div>
    </PageBody>
  )
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`h-2.5 w-2.5 rounded-[3px] ${color}`} aria-hidden="true" />
      {label}
    </span>
  )
}

function MarginOrTicket({ data }: { data: DashboardData }) {
  if (!data.showCosts) {
    return (
      <KpiCard
        label="Ticket médio"
        value={money(data.ticket.value)}
        footer={
          <>
            <Delta value={data.ticket.delta} />
            {VS_PREVIOUS}
          </>
        }
      />
    )
  }
  const { margin } = data
  const basisLabel =
    margin.basis === 'accepted' ? 'dos orçamentos aceitos' : 'de todos os orçamentos do período'
  return (
    <KpiCard
      label="Margem média"
      value={margin.loading ? '—' : percent(margin.value)}
      footer={
        <>
          <Delta value={margin.delta} suffix=" p.p." />
          <span className="text-muted">{basisLabel}</span>
        </>
      }
    />
  )
}
