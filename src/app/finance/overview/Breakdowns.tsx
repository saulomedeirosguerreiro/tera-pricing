import type { ReactNode } from 'react'
import { Badge } from '../../../components/ui/Badge'
import { Card, CardHeader } from '../../../components/ui/Card'
import type { FinancialAccount, FinancialEntry } from '../../../lib/api/finance'
import type { Aging, CategorySlice } from '../../../lib/finance/cashflow'
import { accountKindLabel, dueLabel, entryOpenAmount } from '../../../lib/finance/entries'
import { money, percent } from '../../../lib/format'
import { RowAction } from '../financeShared'

/** Barra de proporção: o comprimento é o dado; o valor vem sempre escrito ao lado. */
function Meter({ share, color }: { share: number; color: string }) {
  return (
    <span aria-hidden="true" className="block h-2 overflow-hidden rounded-full bg-divider">
      <span
        className="block h-full rounded-full"
        style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%`, background: color }}
      />
    </span>
  )
}

const emptyClass = 'py-6 text-center text-sm text-muted'

export function LegendKey({
  color,
  label,
  dashed = false,
}: {
  color: string
  label: string
  dashed?: boolean
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-label">
      {dashed ? (
        <span
          aria-hidden="true"
          className="w-4 border-t-2 border-dashed"
          style={{ borderColor: color }}
        />
      ) : (
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 rounded-[3px]"
          style={{ background: color }}
        />
      )}
      {label}
    </span>
  )
}

export function CategoryRanking({
  title,
  subtitle,
  slices,
  color,
  empty,
  toolbar,
}: {
  title: string
  subtitle: string
  slices: CategorySlice[]
  color: string
  empty: string
  /** No celular, o alternador Saídas/Entradas fica dentro do card. */
  toolbar?: ReactNode
}) {
  return (
    <Card className="p-5">
      <CardHeader title={title} subtitle={subtitle} />
      {toolbar ? <div className="mb-4">{toolbar}</div> : null}
      {slices.length === 0 ? (
        <p className={emptyClass}>{empty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {slices.map((slice) => (
            <li key={slice.id}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-ink">{slice.name}</span>
                <span className="shrink-0 tabular-nums">
                  <span className="font-semibold text-ink">{money(slice.amount)}</span>
                  <span className="ml-2 inline-block w-12 text-right text-muted">
                    {percent(slice.share)}
                  </span>
                </span>
              </div>
              <Meter share={slice.share} color={color} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function AccountBalances({
  accounts,
  total,
  color,
}: {
  accounts: FinancialAccount[]
  total: number
  color: string
}) {
  const max = Math.max(0, ...accounts.map((account) => account.balance))
  return (
    <Card className="p-5">
      <CardHeader title="Saldo por conta" subtitle={`${money(total)} somando as contas ativas`} />
      {accounts.length === 0 ? (
        <p className={emptyClass}>Nenhuma conta ativa.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {accounts.map((account) => (
            <li key={account.id}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: account.color }}
                  />
                  <span className="truncate text-ink">{account.name}</span>
                  <span className="hidden shrink-0 text-xs text-muted sm:inline">
                    {accountKindLabel(account.kind)}
                  </span>
                </span>
                <span
                  className={`shrink-0 font-semibold tabular-nums ${account.balance < 0 ? 'text-danger' : 'text-ink'}`}
                >
                  {money(account.balance)}
                </span>
              </div>
              <Meter share={max > 0 ? account.balance / max : 0} color={color} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function AgingBlock({ title, aging, color }: { title: string; aging: Aging; color: string }) {
  const max = Math.max(...aging.rows.map((row) => row.amount))
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        <p className="text-[13px] text-muted">
          {money(aging.total)} em aberto
          {aging.overdue > 0 ? (
            <>
              {' · '}
              <span className="font-semibold text-danger">{money(aging.overdue)} em atraso</span>
            </>
          ) : null}
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {aging.rows.map((row) => (
          <li key={row.key} className="text-[13px]">
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <span className="min-w-0 text-label">{row.label}</span>
              <span className="shrink-0 text-right tabular-nums">
                <span className="font-semibold text-ink">{money(row.amount)}</span>
                <span className="ml-1.5 text-muted">({row.count})</span>
              </span>
            </div>
            <Meter share={max > 0 ? row.amount / max : 0} color={color} />
          </li>
        ))}
      </ul>
    </div>
  )
}

export function AgingCard({
  receivable,
  payable,
  colors,
}: {
  receivable: Aging
  payable: Aging
  colors: { receivable: string; payable: string }
}) {
  return (
    <Card className="p-5">
      <CardHeader
        title="Contas em aberto por atraso"
        subtitle="Quanto está a vencer e há quanto tempo o restante venceu"
      />
      {receivable.total === 0 && payable.total === 0 ? (
        <p className={emptyClass}>Nenhuma conta em aberto.</p>
      ) : (
        <div className="flex flex-col gap-5">
          <AgingBlock title="A receber" aging={receivable} color={colors.receivable} />
          <AgingBlock title="A pagar" aging={payable} color={colors.payable} />
        </div>
      )}
    </Card>
  )
}

const LIMIT = 6

export function DueList({
  title,
  subtitle,
  entries,
  today,
  empty,
  onSettle,
  onSeeAll,
}: {
  title: string
  subtitle: string
  entries: FinancialEntry[]
  today: string
  empty: string
  onSettle: (entry: FinancialEntry) => void
  onSeeAll: () => void
}) {
  return (
    <Card className="p-5">
      <CardHeader
        title={title}
        subtitle={subtitle}
        action={
          entries.length > 0 ? <RowAction onClick={onSeeAll}>Ver todas</RowAction> : undefined
        }
      />
      {entries.length === 0 ? (
        <p className={emptyClass}>{empty}</p>
      ) : (
        <ul className="-my-1 divide-y divide-divider">
          {entries.slice(0, LIMIT).map((entry) => {
            const receivable = entry.direction === 'receivable'
            return (
              <li key={entry.id} className="flex items-center gap-2 py-2 sm:gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">
                    {entry.counterparty_name || entry.description || 'Sem descrição'}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    <Badge tone={receivable ? 'blue' : 'orange'}>
                      {receivable ? 'A receber' : 'A pagar'}
                    </Badge>
                    {dueLabel(entry.due_date, today)}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-semibold text-ink tabular-nums">
                  {money(entryOpenAmount(entry))}
                </span>
                <RowAction onClick={() => onSettle(entry)}>
                  {receivable ? 'Receber' : 'Pagar'}
                </RowAction>
              </li>
            )
          })}
        </ul>
      )}
      {entries.length > LIMIT ? (
        <p className="mt-3 text-xs text-muted">
          Mostrando {LIMIT} de {entries.length}.
        </p>
      ) : null}
    </Card>
  )
}
