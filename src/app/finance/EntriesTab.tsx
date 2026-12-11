import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../../components/EmptyState'
import { Icon } from '../../components/icons'
import { SelectField } from '../../components/TextField'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { Segmented } from '../../components/ui/Segmented'
import {
  deleteEntry,
  financeKeys,
  invalidateFinance,
  listEntries,
  listTransactions,
  setEntryCancelled,
  type FinancialEntry,
} from '../../lib/api/finance'
import { friendlyError } from '../../lib/errors'
import {
  ENTRY_SITUATION_TONE,
  dueLabel,
  entryOpenAmount,
  entrySituation,
  entrySituationLabel,
  entryTotals,
  type EntrySituation,
} from '../../lib/finance/entries'
import { money } from '../../lib/format'
import { formatDay, todayIso } from '../../lib/quotes/commissionReport'
import { normalizeSearch } from '../../lib/text'
import { EditEntrySheet, NewEntrySheet, SettleSheet } from './EntrySheets'
import {
  inRange,
  initialPeriod,
  rangeOf,
  tdClass,
  thClass,
  useCompanyName,
  useFinanceLookups,
  type FormMessage,
} from './financeHelpers'
import { AttachmentButton } from './attachments/Attachments'
import { RecurrencesSheet } from './recurrence/RecurrencesSheet'
import { ExportMenu } from './export/ExportMenu'
import { entriesExport } from '../../lib/finance/export'
import { useAttachments } from './attachments/attachmentHelpers'
import { Message, PeriodFilter, RowAction, Stat, StatStrip } from './financeShared'
import { useConfirm } from '../../components/ui/ConfirmDialog'

type DirectionFilter = 'all' | 'payable' | 'receivable'
const DIRECTION_OPTIONS: { value: DirectionFilter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'payable', label: 'A pagar' },
  { value: 'receivable', label: 'A receber' },
]

type SituationFilter = 'all' | 'open' | EntrySituation
const SITUATION_OPTIONS: { value: SituationFilter; label: string }[] = [
  { value: 'all', label: 'Todas as situações' },
  { value: 'open', label: 'Em aberto' },
  { value: 'overdue', label: 'Vencidas' },
  { value: 'partial', label: 'Parciais' },
  { value: 'paid', label: 'Pagas / recebidas' },
  { value: 'cancelled', label: 'Canceladas' },
]

/** Contas a pagar e a receber: o que foi prometido, o que já entrou/saiu e o que venceu. */
export function EntriesTab({ orgId }: { orgId: string }) {
  const queryClient = useQueryClient()
  const { accounts: accountsQuery, categories: categoriesQuery } = useFinanceLookups(orgId)
  const entriesQuery = useQuery({
    queryKey: financeKeys.entries(orgId),
    queryFn: () => listEntries(orgId),
  })
  const transactionsQuery = useQuery({
    queryKey: financeKeys.transactions(orgId),
    queryFn: () => listTransactions(orgId),
  })

  const [period, setPeriod] = useState(initialPeriod)
  const [direction, setDirection] = useState<DirectionFilter>('all')
  const [situation, setSituation] = useState<SituationFilter>('all')
  const [categoryId, setCategoryId] = useState('all')
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [recurrences, setRecurrences] = useState(false)
  const [settling, setSettling] = useState<FinancialEntry | null>(null)
  const [editing, setEditing] = useState<FinancialEntry | null>(null)
  // ?entry=<id>: vindo de um lembrete de vencimento, abre direto a conta.
  const [params, setParams] = useSearchParams()
  const linkedId = params.get('entry')
  const linked = linkedId ? (entriesQuery.data?.find((e) => e.id === linkedId) ?? null) : null
  const shown = editing ?? linked
  const [message, setMessage] = useState<FormMessage>(null)
  const attachmentsQuery = useAttachments(orgId)

  /** Documentos da conta mais os comprovantes dos pagamentos dela. */
  const attachmentCount = (entryId: string) => {
    const payments = new Set(
      (transactionsQuery.data ?? []).filter((t) => t.entry_id === entryId).map((t) => t.id),
    )
    return (attachmentsQuery.data ?? []).filter(
      (a) => a.entry_id === entryId || (a.transaction_id != null && payments.has(a.transaction_id)),
    ).length
  }

  const today = todayIso()
  const company = useCompanyName()
  const range = rangeOf(period)
  const accounts = accountsQuery.data ?? []
  const categories = categoriesQuery.data ?? []

  const inPeriod = useMemo(
    () => (entriesQuery.data ?? []).filter((entry) => inRange(entry.due_date, range)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entriesQuery.data, range?.from, range?.to],
  )
  const listed = useMemo(() => {
    const term = normalizeSearch(search)
    return inPeriod.filter((entry) => {
      if (direction !== 'all' && entry.direction !== direction) return false
      if (categoryId !== 'all' && entry.category_id !== categoryId) return false
      const current = entrySituation(entry, today)
      if (situation === 'open' && (current === 'paid' || current === 'cancelled')) return false
      if (situation !== 'all' && situation !== 'open' && current !== situation) return false
      if (
        term &&
        !normalizeSearch(`${entry.counterparty_name ?? ''} ${entry.description ?? ''}`).includes(
          term,
        )
      )
        return false
      return true
    })
  }, [inPeriod, direction, categoryId, situation, search, today])

  const totals = entryTotals(inPeriod, today)

  async function run(action: () => Promise<void>, fallback: string) {
    setMessage(null)
    try {
      await action()
      await invalidateFinance(queryClient, orgId)
    } catch (err) {
      setMessage({ kind: 'error', text: friendlyError(err, fallback) })
    }
  }

  const confirm = useConfirm()
  async function remove(entry: FinancialEntry) {
    const ok = await confirm({
      title: `Excluir esta conta de ${money(entry.amount)}?`,
      body: 'Essa ação não pode ser desfeita.',
      confirmLabel: 'Excluir conta',
      danger: true,
    })
    if (!ok) return
    void run(() => deleteEntry(entry.id), 'Não foi possível excluir a conta.')
  }

  let content
  if (entriesQuery.isLoading) {
    content = <LoadingBlock />
  } else if (entriesQuery.isError) {
    content = <ErrorState onRetry={() => void entriesQuery.refetch()} />
  } else if (listed.length === 0) {
    content = (
      <EmptyState
        icon="coins"
        title="Nenhuma conta com esses filtros"
        description="Cadastre contas a pagar e a receber, ou defina o recebimento de uma venda."
      />
    )
  } else {
    content = (
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-sm">
            <thead>
              <tr className="bg-subtle text-left text-xs text-muted">
                <th scope="col" className={thClass}>
                  Fornecedor / cliente
                </th>
                <th scope="col" className={`${thClass} text-right`}>
                  Valor
                </th>
                <th scope="col" className={thClass}>
                  Categoria
                </th>
                <th scope="col" className={thClass}>
                  Vencimento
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
              {listed.map((entry) => {
                const current = entrySituation(entry, today)
                const receivable = entry.direction === 'receivable'
                const open = entryOpenAmount(entry)
                const category = categories.find((c) => c.id === entry.category_id)
                return (
                  <tr key={entry.id} className="border-t border-divider align-top">
                    <td className={tdClass}>
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink">
                          {entry.counterparty_name ?? '—'}
                        </span>
                        <Badge tone={receivable ? 'green' : 'orange'}>
                          {receivable ? 'A receber' : 'A pagar'}
                        </Badge>
                        {entry.installment_number ? (
                          <Badge tone="gray">
                            {entry.installment_number}/{entry.installment_count}
                          </Badge>
                        ) : null}
                        {entry.recurrence_id ? <Badge tone="blue">Recorrente</Badge> : null}
                      </span>
                      {entry.description ? (
                        <span className="mt-0.5 block text-[13px] text-muted">
                          {entry.description}
                        </span>
                      ) : null}
                      {entry.sale_id ? (
                        <Link
                          to={`/sales?id=${entry.sale_id}`}
                          className="mt-0.5 inline-block text-[13px] text-link hover:underline"
                        >
                          Ver venda
                        </Link>
                      ) : null}
                    </td>
                    <td className={`${tdClass} text-right`}>
                      <span
                        className={`font-semibold ${current === 'cancelled' ? 'text-muted line-through' : receivable ? 'text-link-hover' : 'text-ink'}`}
                      >
                        {money(entry.amount)}
                      </span>
                      {entry.paid_amount > 0 && open > 0 ? (
                        <span className="block text-xs text-muted">falta {money(open)}</span>
                      ) : null}
                    </td>
                    <td className={`${tdClass} text-muted`}>{category?.name ?? '—'}</td>
                    <td className={tdClass}>
                      {formatDay(entry.due_date)}
                      {current !== 'paid' && current !== 'cancelled' ? (
                        <span
                          className={`block text-xs ${current === 'overdue' ? 'font-semibold text-danger' : 'text-muted'}`}
                        >
                          {dueLabel(entry.due_date, today)}
                        </span>
                      ) : null}
                    </td>
                    <td className={tdClass}>
                      <Badge tone={ENTRY_SITUATION_TONE[current]}>
                        {entrySituationLabel(current, entry.direction)}
                      </Badge>
                      {entry.settled_on ? (
                        <span className="block text-xs text-muted">
                          em {formatDay(entry.settled_on)}
                        </span>
                      ) : null}
                    </td>
                    <td className={`${tdClass} text-right whitespace-nowrap`}>
                      <div className="flex items-center justify-end gap-1">
                        {open > 0 ? (
                          <RowAction onClick={() => setSettling(entry)}>
                            {receivable ? 'Receber' : 'Pagar'}
                          </RowAction>
                        ) : null}
                        <AttachmentButton
                          count={attachmentCount(entry.id)}
                          onClick={() => setEditing(entry)}
                        />
                        <RowAction onClick={() => setEditing(entry)}>Detalhes</RowAction>
                        {entry.origin !== 'commission' && entry.paid_amount === 0 ? (
                          <>
                            <RowAction
                              onClick={() =>
                                void run(
                                  () => setEntryCancelled(entry.id, entry.status === 'open'),
                                  'Não foi possível atualizar a conta.',
                                )
                              }
                            >
                              {entry.status === 'open' ? 'Cancelar' : 'Reabrir'}
                            </RowAction>
                            <RowAction danger onClick={() => void remove(entry)}>
                              Excluir
                            </RowAction>
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-divider px-5 py-3 text-[13px] text-muted">
          {listed.length} {listed.length === 1 ? 'conta' : 'contas'} · em aberto a receber{' '}
          {money(entryTotals(listed, today).receivableOpen)} · em aberto a pagar{' '}
          {money(entryTotals(listed, today).payableOpen)}
        </p>
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <section
          aria-label="Filtros"
          className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end"
        >
          <PeriodFilter label="Vencimento" state={period} onChange={setPeriod} />
        </section>
        <div className="flex flex-wrap gap-3">
          <ExportMenu
            disabled={listed.length === 0}
            build={() =>
              entriesExport(listed, categories, {
                company,
                range,
                today,
                filters: [
                  direction !== 'all'
                    ? `Tipo: ${DIRECTION_OPTIONS.find((o) => o.value === direction)?.label}`
                    : null,
                  situation !== 'all'
                    ? `Situação: ${SITUATION_OPTIONS.find((o) => o.value === situation)?.label}`
                    : null,
                  categoryId !== 'all'
                    ? `Categoria: ${categories.find((c) => c.id === categoryId)?.name}`
                    : null,
                  search.trim() ? `Busca: ${search.trim()}` : null,
                ].filter((f): f is string => f != null),
              })
            }
          />
          <Button variant="secondary" onClick={() => setRecurrences(true)}>
            Recorrências
          </Button>
          <Button onClick={() => setCreating(true)}>
            <Icon name="plus" size={16} />
            Nova conta
          </Button>
        </div>
      </div>

      <StatStrip>
        <Stat label="A receber" value={money(totals.receivableOpen)} tone="good" />
        <Stat label="A pagar" value={money(totals.payableOpen)} tone="warn" />
        <Stat label="Já recebido" value={money(totals.received)} />
        <Stat label="Já pago" value={money(totals.paid)} />
      </StatStrip>
      <p className="text-[13px] text-muted">
        Vencendo hoje: <strong className="text-ink">{totals.dueToday}</strong> · Vencidas:{' '}
        <strong className={totals.overdue > 0 ? 'text-danger' : 'text-ink'}>
          {totals.overdue}
        </strong>
      </p>

      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end">
        <Segmented
          label="Tipo"
          options={DIRECTION_OPTIONS}
          value={direction}
          onChange={setDirection}
          tone="light"
          size="lg"
        />
        <SelectField
          label="Situação"
          value={situation}
          onChange={(e) => setSituation(e.target.value as SituationFilter)}
          wrapperClassName="lg:w-[200px]"
        >
          {SITUATION_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Categoria"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          wrapperClassName="lg:w-[200px]"
        >
          <option value="all">Todas as categorias</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </SelectField>
        <label className="flex flex-1 flex-col gap-1.5 text-[13px] font-medium text-label lg:min-w-[200px]">
          Buscar
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cliente, fornecedor ou descrição"
            className="h-10 rounded-[9px] border border-line bg-white px-3 text-base font-normal text-ink outline-none focus:border-mint-dark sm:text-sm"
          />
        </label>
      </div>

      <Message message={message} />
      {content}

      {creating ? (
        <NewEntrySheet
          orgId={orgId}
          accounts={accounts}
          categories={categories}
          onClose={() => setCreating(false)}
        />
      ) : null}
      {recurrences ? (
        <RecurrencesSheet
          orgId={orgId}
          accounts={accounts}
          categories={categories}
          onClose={() => setRecurrences(false)}
        />
      ) : null}
      {settling ? (
        <SettleSheet
          orgId={orgId}
          entry={settling}
          accounts={accounts}
          onClose={() => setSettling(null)}
        />
      ) : null}
      {shown ? (
        <EditEntrySheet
          orgId={orgId}
          entry={shown}
          accounts={accounts}
          categories={categories}
          payments={(transactionsQuery.data ?? []).filter((t) => t.entry_id === shown.id)}
          onClose={() => {
            setEditing(null)
            if (linkedId) {
              const next = new URLSearchParams(params)
              next.delete('entry')
              setParams(next, { replace: true })
            }
          }}
        />
      ) : null}
    </div>
  )
}
