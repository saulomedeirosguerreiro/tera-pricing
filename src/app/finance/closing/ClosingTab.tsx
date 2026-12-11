import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '../../../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../../../components/EmptyState'
import { Icon } from '../../../components/icons'
import { Badge } from '../../../components/ui/Badge'
import { Card } from '../../../components/ui/Card'
import { Segmented } from '../../../components/ui/Segmented'
import { listCashDays, type CashDay } from '../../../lib/api/cashClosings'
import { financeKeys, listTransactions } from '../../../lib/api/finance'
import {
  DAY_STATUS_LABEL,
  DAY_STATUS_TONE,
  suggestedDay,
  type DayStatus,
} from '../../../lib/finance/closing'
import { money } from '../../../lib/format'
import { formatDay, todayIso } from '../../../lib/quotes/commissionReport'
import { useIsWide } from '../../../lib/useBreakpoint'
import { tdClass, thClass, useFinanceLookups } from '../financeHelpers'
import { RowAction, Stat, StatStrip } from '../financeShared'
import { CloseDaySheet } from './CloseDaySheet'
import { ClosingDetailSheet } from './ClosingDetailSheet'

type StatusFilter = 'all' | DayStatus
const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'in_progress', label: 'Em andamento' },
  { value: 'pending', label: 'Pendente' },
  { value: 'closed', label: 'Fechado' },
]

/** Fechamento de caixa: um dia por linha. Fechado não muda mais até ser reaberto. */
export function ClosingTab({ orgId }: { orgId: string }) {
  const { accounts: accountsQuery, categories: categoriesQuery } = useFinanceLookups(orgId)
  const daysQuery = useQuery({
    queryKey: financeKeys.cashDays(orgId),
    queryFn: () => listCashDays(orgId),
  })
  const transactionsQuery = useQuery({
    queryKey: financeKeys.transactions(orgId),
    queryFn: () => listTransactions(orgId),
  })
  const wide = useIsWide()
  const [status, setStatus] = useState<StatusFilter>('all')
  const [closing, setClosing] = useState<string | null>(null)
  const [viewing, setViewing] = useState<CashDay | null>(null)

  const today = todayIso()
  const days = daysQuery.data ?? []
  const listed = days.filter((d) => status === 'all' || d.status === status)
  const pending = days.filter((d) => d.status === 'pending').length
  const closed = days.filter((d) => d.status === 'closed').length
  const todayDay = days.find((d) => d.day === today)
  const lastClosed = days.find((d) => d.status === 'closed')

  let content
  if (daysQuery.isLoading) {
    content = <LoadingBlock />
  } else if (daysQuery.isError) {
    content = <ErrorState onRetry={() => void daysQuery.refetch()} />
  } else if (listed.length === 0) {
    content = (
      <EmptyState
        icon="lock"
        title={
          days.length === 0 ? 'Nenhum dia com movimentação ainda' : 'Nenhum dia nessa situação'
        }
        description="Cada dia com entradas ou saídas aparece aqui para ser conferido e fechado."
      />
    )
  } else if (wide) {
    content = (
      <Card className="overflow-hidden">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-subtle text-left text-xs text-muted">
              <th scope="col" className={thClass}>
                Dia
              </th>
              <th scope="col" className={`${thClass} text-right`}>
                Entradas
              </th>
              <th scope="col" className={`${thClass} text-right`}>
                Saídas
              </th>
              <th scope="col" className={`${thClass} text-right`}>
                Líquido
              </th>
              <th scope="col" className={thClass}>
                Situação
              </th>
              <th scope="col" className={thClass}>
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {listed.map((d) => {
              const net = d.total_in - d.total_out
              return (
                <tr key={d.day} className="border-t border-divider align-top">
                  <td className={tdClass}>
                    <span className="font-semibold text-ink">{formatDay(d.day)}</span>
                    <span className="block text-xs text-muted">
                      {d.transaction_count === 1
                        ? '1 lançamento'
                        : `${d.transaction_count} lançamentos`}
                    </span>
                    {d.status !== 'closed' && d.reopen_reason ? (
                      <span className="block text-xs text-warn-ink">
                        Reaberto: {d.reopen_reason}
                      </span>
                    ) : null}
                  </td>
                  <td className={`${tdClass} text-right font-medium text-link-hover`}>
                    {money(d.total_in)}
                  </td>
                  <td className={`${tdClass} text-right font-medium text-danger`}>
                    {money(d.total_out)}
                  </td>
                  <td
                    className={`${tdClass} text-right font-semibold ${net < 0 ? 'text-danger' : 'text-ink'}`}
                  >
                    {money(net)}
                  </td>
                  <td className={tdClass}>
                    <Badge tone={DAY_STATUS_TONE[d.status]}>{DAY_STATUS_LABEL[d.status]}</Badge>
                  </td>
                  <td className={`${tdClass} text-right`}>
                    {d.status === 'closed' ? (
                      <RowAction onClick={() => setViewing(d)}>Ver</RowAction>
                    ) : (
                      <RowAction onClick={() => setClosing(d.day)}>Fechar</RowAction>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>
    )
  } else {
    content = (
      <ul aria-label="Dias" className="grid gap-3 md:grid-cols-2">
        {listed.map((d) => {
          const net = d.total_in - d.total_out
          return (
            <li
              key={d.day}
              className="flex flex-col gap-3 rounded-[14px] border border-line-soft bg-white p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-ink">{formatDay(d.day)}</p>
                  <p className="text-[13px] text-muted">
                    {d.transaction_count === 1
                      ? '1 lançamento'
                      : `${d.transaction_count} lançamentos`}
                  </p>
                </div>
                <Badge tone={DAY_STATUS_TONE[d.status]}>{DAY_STATUS_LABEL[d.status]}</Badge>
              </div>
              {d.status !== 'closed' && d.reopen_reason ? (
                <p className="text-[13px] text-warn-ink">Reaberto: {d.reopen_reason}</p>
              ) : null}
              <dl className="grid grid-cols-3 gap-2 text-[13px]">
                <div className="min-w-0">
                  <dt className="text-xs text-muted">Entradas</dt>
                  <dd className="font-medium whitespace-nowrap text-link-hover tabular-nums">
                    {money(d.total_in)}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-muted">Saídas</dt>
                  <dd className="font-medium whitespace-nowrap text-danger tabular-nums">
                    {money(d.total_out)}
                  </dd>
                </div>
                <div className="min-w-0 text-right">
                  <dt className="text-xs text-muted">Líquido</dt>
                  <dd
                    className={`font-semibold whitespace-nowrap tabular-nums ${net < 0 ? 'text-danger' : 'text-ink'}`}
                  >
                    {money(net)}
                  </dd>
                </div>
              </dl>
              {d.status === 'closed' ? (
                <Button variant="secondary" className="h-11 w-full" onClick={() => setViewing(d)}>
                  Ver
                </Button>
              ) : (
                <Button className="h-11 w-full" onClick={() => setClosing(d.day)}>
                  Fechar
                </Button>
              )}
            </li>
          )
        })}
      </ul>
    )
  }

  const oldestPending = [...days].reverse().find((d) => d.status === 'pending')

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <Segmented
            label="Situação"
            options={STATUS_OPTIONS}
            value={status}
            onChange={setStatus}
            tone="light"
            size="lg"
          />
        </div>
        <Button onClick={() => setClosing(suggestedDay(days, today))}>
          <Icon name="lock" size={16} />
          Fechar caixa
        </Button>
      </div>

      <StatStrip>
        <Stat label="Hoje" value={todayDay ? DAY_STATUS_LABEL[todayDay.status] : 'Sem movimento'} />
        <Stat label="Dias pendentes" value={pending} tone={pending > 0 ? 'warn' : undefined} />
        <Stat label="Dias fechados" value={closed} />
        <Stat label="Último fechamento" value={lastClosed ? formatDay(lastClosed.day) : '—'} />
      </StatStrip>

      {oldestPending ? (
        <p
          role="status"
          className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-warn-line bg-warn-surface px-4 py-3 text-sm text-warn-ink"
        >
          <span>
            {pending === 1
              ? `O dia ${formatDay(oldestPending.day)} está sem fechamento.`
              : `${pending} dias sem fechamento, o mais antigo é ${formatDay(oldestPending.day)}.`}
          </span>
          <button
            type="button"
            onClick={() => setClosing(oldestPending.day)}
            className="-my-2 inline-flex min-h-11 items-center font-semibold underline focus-visible:outline-2 focus-visible:outline-mint-dark"
          >
            Fechar o mais antigo
          </button>
        </p>
      ) : null}

      {content}

      {closing ? (
        <CloseDaySheet
          orgId={orgId}
          initialDay={closing}
          days={days}
          accounts={accountsQuery.data ?? []}
          categories={categoriesQuery.data ?? []}
          transactions={transactionsQuery.data ?? []}
          onClose={() => setClosing(null)}
        />
      ) : null}
      {viewing ? (
        <ClosingDetailSheet
          orgId={orgId}
          day={viewing}
          days={days}
          accounts={accountsQuery.data ?? []}
          categories={categoriesQuery.data ?? []}
          transactions={transactionsQuery.data ?? []}
          onClose={() => setViewing(null)}
        />
      ) : null}
    </div>
  )
}
