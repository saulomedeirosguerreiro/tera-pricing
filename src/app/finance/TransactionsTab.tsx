import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../../components/EmptyState'
import { Icon } from '../../components/icons'
import { AnimatedList, AnimatedRow, FadeItem } from '../../components/motion/AnimatedList'
import { SelectField, TextField } from '../../components/TextField'
import { Badge, type BadgeTone } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { Segmented } from '../../components/ui/Segmented'
import { Sheet } from '../../components/ui/Sheet'
import {
  createTransaction,
  deleteTransaction,
  financeKeys,
  invalidateFinance,
  listTransactions,
  type FinancialAccount,
  type FinancialCategory,
  type FinancialTransaction,
} from '../../lib/api/finance'
import { uploadAttachments } from '../../lib/api/attachments'
import { transactionsExport } from '../../lib/finance/export'
import { ExportMenu } from './export/ExportMenu'
import { listSales } from '../../lib/api/sales'
import { friendlyError } from '../../lib/errors'
import {
  TRANSACTION_ORIGIN_LABEL,
  transactionOrigin,
  transactionTotals,
  type TransactionOrigin,
} from '../../lib/finance/entries'
import { money } from '../../lib/format'
import { formatDay, todayIso } from '../../lib/quotes/commissionReport'
import { normalizeSearch } from '../../lib/text'
import {
  fieldErrors,
  transactionSchema,
  type TransactionFormValues,
} from '../../lib/validation/finance'
import {
  inRange,
  initialPeriod,
  methodLabel,
  periodChip,
  rangeOf,
  tdClass,
  thClass,
  useCompanyName,
  useFinanceLookups,
  type FormMessage,
} from './financeHelpers'
import { AttachmentButton, AttachmentsSheet, StagedAttachments } from './attachments/Attachments'
import { attachmentsOf, useAttachments } from './attachments/attachmentHelpers'
import {
  AccountSelect,
  Message,
  MoneyField,
  PaymentMethodSelect,
  PeriodFilter,
  Stat,
  StatStrip,
} from './financeShared'
import { ActionRow } from '../../components/ui/ActionRow'
import { ActionMenu, type ActionItem } from '../../components/ui/ActionMenu'
import { useConfirm, useNotify } from '../../components/ui/ConfirmDialog'
import { FilterBar } from '../../components/ui/FilterBar'
import { useIsWide } from '../../lib/useBreakpoint'
import { track } from '../../lib/analytics/ga'

type DirectionFilter = 'all' | 'in' | 'out'
const DIRECTION_OPTIONS: { value: DirectionFilter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'in', label: 'Entradas' },
  { value: 'out', label: 'Saídas' },
]

const ORIGIN_TONE: Record<TransactionOrigin, BadgeTone> = {
  manual: 'gray',
  received: 'green',
  paid: 'orange',
  transfer: 'blue',
}

/** Movimentações: todo dinheiro que entrou ou saiu de uma conta, venha de onde vier. */
export function TransactionsTab({ orgId }: { orgId: string }) {
  const queryClient = useQueryClient()
  const wide = useIsWide()
  const { accounts: accountsQuery, categories: categoriesQuery } = useFinanceLookups(orgId)
  const transactionsQuery = useQuery({
    queryKey: financeKeys.transactions(orgId),
    queryFn: () => listTransactions(orgId),
  })

  const [period, setPeriod] = useState(initialPeriod)
  const [direction, setDirection] = useState<DirectionFilter>('all')
  const [accountId, setAccountId] = useState('all')
  const [categoryId, setCategoryId] = useState('all')
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [attaching, setAttaching] = useState<FinancialTransaction | null>(null)
  const [message, setMessage] = useState<FormMessage>(null)
  const attachmentsQuery = useAttachments(orgId)

  const company = useCompanyName()
  const range = rangeOf(period)
  const accounts = accountsQuery.data ?? []
  const categories = categoriesQuery.data ?? []

  // Trocar de filtro troca a lista de uma vez; só inclusão/exclusão dentro do filtro anima.
  const filterKey = JSON.stringify([period, direction, accountId, categoryId, search])
  const listed = useMemo(() => {
    const term = normalizeSearch(search)
    return (transactionsQuery.data ?? []).filter((tx) => {
      if (!inRange(tx.occurred_on, range)) return false
      if (direction !== 'all' && tx.direction !== direction) return false
      if (accountId !== 'all' && tx.account_id !== accountId) return false
      if (categoryId !== 'all' && tx.category_id !== categoryId) return false
      if (
        term &&
        !normalizeSearch(
          `${tx.description ?? ''} ${tx.counterparty_name ?? ''} ${tx.document_number ?? ''}`,
        ).includes(term)
      )
        return false
      return true
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactionsQuery.data, range?.from, range?.to, direction, accountId, categoryId, search])

  const totals = transactionTotals(listed, accountId !== 'all')

  const confirm = useConfirm()
  async function remove(tx: FinancialTransaction) {
    const origin = transactionOrigin(tx)
    const kind = origin === 'received' ? 'recebimento' : 'pagamento'
    const warning =
      origin === 'transfer'
        ? {
            title: 'Excluir a transferência?',
            body: 'As duas pontas (saída e entrada) são removidas.',
            confirmLabel: 'Excluir transferência',
          }
        : origin === 'manual'
          ? {
              title: `Excluir o lançamento de ${money(tx.amount)}?`,
              confirmLabel: 'Excluir lançamento',
            }
          : {
              title: `Desfazer este ${kind} de ${money(tx.amount)}?`,
              body: 'A conta volta a ficar em aberto.',
              confirmLabel: `Desfazer ${kind}`,
            }
    if (!(await confirm({ ...warning, danger: true }))) return
    setMessage(null)
    try {
      await deleteTransaction(tx.id)
      await invalidateFinance(queryClient, orgId)
    } catch (err) {
      setMessage({ kind: 'error', text: friendlyError(err, 'Não foi possível excluir.') })
    }
  }

  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? '—'
  const nameOf = (tx: FinancialTransaction) =>
    tx.counterparty_name ?? tx.description ?? TRANSACTION_ORIGIN_LABEL[transactionOrigin(tx)]
  const attachmentCount = (tx: FinancialTransaction) =>
    attachmentsOf(attachmentsQuery.data, { transaction_id: tx.id }).length
  const menuItems = (tx: FinancialTransaction): ActionItem[] => {
    const origin = transactionOrigin(tx)
    return [
      {
        label: attachmentCount(tx) > 0 ? 'Comprovantes' : 'Anexar comprovante',
        onSelect: () => setAttaching(tx),
      },
      {
        label: origin === 'received' || origin === 'paid' ? 'Desfazer' : 'Excluir',
        danger: true,
        onSelect: () => void remove(tx),
      },
    ]
  }

  let content
  if (transactionsQuery.isLoading) {
    content = <LoadingBlock />
  } else if (transactionsQuery.isError) {
    content = <ErrorState onRetry={() => void transactionsQuery.refetch()} />
  } else if (listed.length === 0) {
    content = (
      <EmptyState
        icon="coins"
        title="Nenhuma movimentação com esses filtros"
        description="Recebimentos, pagamentos, lançamentos diretos e transferências aparecem aqui."
      />
    )
  } else if (wide) {
    content = (
      <Card className="overflow-hidden">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-subtle text-left text-xs text-muted">
              <th scope="col" className={thClass}>
                Data
              </th>
              <th scope="col" className={thClass}>
                Descrição
              </th>
              <th scope="col" className={`${thClass} text-right`}>
                Valor
              </th>
              <th scope="col" className={thClass}>
                Conta
              </th>
              <th scope="col" className={thClass}>
                Categoria
              </th>
              <th scope="col" className={thClass}>
                Origem
              </th>
              <th scope="col" className={thClass}>
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <AnimatedList resetKey={filterKey}>
              {listed.map((tx) => {
                const origin = transactionOrigin(tx)
                const incoming = tx.direction === 'in'
                return (
                  <AnimatedRow key={tx.id} className="border-t border-divider align-top">
                    <td className={`${tdClass} whitespace-nowrap`}>{formatDay(tx.occurred_on)}</td>
                    <td className={tdClass}>
                      <span className="font-semibold text-ink">
                        {tx.counterparty_name ?? tx.description ?? '—'}
                      </span>
                      {tx.counterparty_name && tx.description ? (
                        <span className="block text-[13px] text-muted">{tx.description}</span>
                      ) : null}
                      <span className="block text-xs text-muted">
                        {[
                          tx.payment_method ? methodLabel(tx.payment_method) : null,
                          tx.document_number ? `Doc. ${tx.document_number}` : null,
                          tx.notes,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      {tx.sale_id ? (
                        <Link
                          to={`/sales?id=${tx.sale_id}`}
                          className="text-[13px] text-link hover:underline"
                        >
                          Ver venda
                        </Link>
                      ) : null}
                    </td>
                    <td
                      className={`${tdClass} text-right font-semibold whitespace-nowrap ${incoming ? 'text-link-hover' : 'text-danger'}`}
                    >
                      {incoming ? '+ ' : '− '}
                      {money(tx.amount)}
                    </td>
                    <td className={tdClass}>
                      {accounts.find((a) => a.id === tx.account_id)?.name ?? '—'}
                    </td>
                    <td className={`${tdClass} text-muted`}>
                      {categories.find((c) => c.id === tx.category_id)?.name ?? '—'}
                    </td>
                    <td className={tdClass}>
                      <Badge tone={ORIGIN_TONE[origin]}>{TRANSACTION_ORIGIN_LABEL[origin]}</Badge>
                    </td>
                    <td className={`${tdClass} text-right whitespace-nowrap`}>
                      <div className="flex items-center justify-end gap-1">
                        {attachmentCount(tx) > 0 ? (
                          <AttachmentButton
                            count={attachmentCount(tx)}
                            onClick={() => setAttaching(tx)}
                          />
                        ) : null}
                        <ActionMenu label={`Mais ações de ${nameOf(tx)}`} items={menuItems(tx)} />
                      </div>
                    </td>
                  </AnimatedRow>
                )
              })}
            </AnimatedList>
          </tbody>
        </table>
      </Card>
    )
  } else {
    const days: { day: string; rows: FinancialTransaction[]; net: number }[] = []
    for (const tx of listed) {
      // Com todas as contas à vista, a transferência é uma linha só: fica a ponta de saída.
      const pair = accountId === 'all' && tx.transfer_id != null
      if (
        pair &&
        tx.direction === 'in' &&
        listed.some((o) => o.transfer_id === tx.transfer_id && o.direction === 'out')
      )
        continue
      let group = days.find((d) => d.day === tx.occurred_on)
      if (!group) {
        group = { day: tx.occurred_on, rows: [], net: 0 }
        days.push(group)
      }
      group.rows.push(tx)
      if (!pair) group.net += tx.direction === 'in' ? tx.amount : -tx.amount
    }
    content = (
      <div className="flex flex-col gap-5">
        {days.map((group) => {
          const net = Math.round(group.net * 100) / 100
          return (
            <section
              key={group.day}
              aria-label={formatDay(group.day)}
              className="flex flex-col gap-2"
            >
              <h3 className="flex items-baseline justify-between gap-3 text-[13px] font-semibold text-ink">
                {formatDay(group.day)}
                <span
                  className={`font-normal tabular-nums ${net < 0 ? 'text-danger' : 'text-muted'}`}
                >
                  saldo do dia {money(net)}
                </span>
              </h3>
              <ul className="divide-y divide-divider rounded-[14px] border border-line-soft bg-white">
                <AnimatedList resetKey={filterKey}>
                  {group.rows.map((tx) => {
                    const origin = transactionOrigin(tx)
                    const incoming = tx.direction === 'in'
                    const other =
                      accountId === 'all' && tx.transfer_id != null
                        ? listed.find((o) => o.transfer_id === tx.transfer_id && o.id !== tx.id)
                        : undefined
                    return (
                      <FadeItem key={tx.id} className="flex items-center gap-2 py-2.5 pr-1 pl-4">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink">{nameOf(tx)}</p>
                          <p className="truncate text-[13px] text-muted">
                            {other
                              ? `${accountName(tx.account_id)} → ${accountName(other.account_id)}`
                              : [
                                  accountName(tx.account_id),
                                  categories.find((c) => c.id === tx.category_id)?.name,
                                  tx.payment_method ? methodLabel(tx.payment_method) : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                          </p>
                          <p className="mt-1 flex flex-wrap items-center gap-2">
                            <Badge tone={ORIGIN_TONE[origin]}>
                              {TRANSACTION_ORIGIN_LABEL[origin]}
                            </Badge>
                            {tx.sale_id ? (
                              <Link
                                to={`/sales?id=${tx.sale_id}`}
                                className="text-[13px] text-link hover:underline"
                              >
                                Ver venda
                              </Link>
                            ) : null}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums ${other ? 'text-ink' : incoming ? 'text-link-hover' : 'text-danger'}`}
                        >
                          {other ? '' : incoming ? '+ ' : '− '}
                          {money(tx.amount)}
                        </span>
                        {attachmentCount(tx) > 0 ? (
                          <AttachmentButton
                            count={attachmentCount(tx)}
                            onClick={() => setAttaching(tx)}
                          />
                        ) : null}
                        <ActionMenu label={`Mais ações de ${nameOf(tx)}`} items={menuItems(tx)} />
                      </FadeItem>
                    )
                  })}
                </AnimatedList>
              </ul>
            </section>
          )
        })}
      </div>
    )
  }

  const accountLabel = accounts.find((a) => a.id === accountId)?.name ?? ''
  const categoryName = categories.find((c) => c.id === categoryId)?.name ?? ''
  const periodLabel = periodChip(period)
  const chips = [
    periodLabel ? { label: periodLabel, onRemove: () => setPeriod(initialPeriod()) } : null,
    accountId !== 'all' ? { label: accountLabel, onRemove: () => setAccountId('all') } : null,
    categoryId !== 'all' ? { label: categoryName, onRemove: () => setCategoryId('all') } : null,
  ].filter((chip): chip is { label: string; onRemove: () => void } => chip != null)
  const countLabel = `${listed.length} ${listed.length === 1 ? 'movimentação' : 'movimentações'}`

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex flex-wrap gap-3">
          <ExportMenu
            disabled={listed.length === 0}
            build={() =>
              transactionsExport(
                listed,
                { accounts, categories, methodLabel },
                {
                  company,
                  range,
                  today: todayIso(),
                  filters: [
                    direction !== 'all'
                      ? `Tipo: ${DIRECTION_OPTIONS.find((o) => o.value === direction)?.label}`
                      : null,
                    accountId !== 'all' ? `Conta: ${accountLabel}` : null,
                    categoryId !== 'all' ? `Categoria: ${categoryName}` : null,
                    search.trim() ? `Busca: ${search.trim()}` : null,
                  ].filter((f): f is string => f != null),
                },
                accountId !== 'all',
              )
            }
          />
          <Button onClick={() => setCreating(true)}>
            <Icon name="plus" size={16} />
            Novo lançamento
          </Button>
        </div>
      </div>

      <StatStrip>
        <Stat label="Entradas" value={money(totals.inflow)} tone="good" />
        <Stat label="Saídas" value={money(totals.outflow)} tone="bad" />
        <Stat
          label="Saldo do período"
          value={money(totals.balance)}
          tone={totals.balance < 0 ? 'bad' : undefined}
        />
        <Stat label="Movimentações" value={listed.length} />
      </StatStrip>
      {accountId === 'all' ? (
        <p className="text-[13px] text-muted">
          Transferências entre contas não entram nos totais (saem de uma e entram em outra).
        </p>
      ) : null}

      <section aria-label="Filtros">
        <FilterBar
          search={{
            label: 'Buscar',
            placeholder: 'Descrição, cliente, fornecedor ou documento',
            value: search,
            onChange: setSearch,
          }}
          primary={
            <div className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              <Segmented
                label="Tipo"
                options={DIRECTION_OPTIONS}
                value={direction}
                onChange={setDirection}
                tone="light"
                size="lg"
                className="max-sm:min-w-full"
              />
            </div>
          }
          chips={chips}
          summary={countLabel}
          applyLabel={`Ver ${countLabel}`}
        >
          <PeriodFilter label="Data" state={period} onChange={setPeriod} />
          <SelectField
            label="Conta"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            wrapperClassName="lg:w-[190px]"
          >
            <option value="all">Todas as contas</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Categoria"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            wrapperClassName="lg:w-[190px]"
          >
            <option value="all">Todas as categorias</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </SelectField>
        </FilterBar>
      </section>

      <Message message={message} />
      {content}

      {creating ? (
        <TransactionSheet
          orgId={orgId}
          accounts={accounts}
          categories={categories}
          onClose={() => setCreating(false)}
        />
      ) : null}
      {attaching ? (
        <AttachmentsSheet
          orgId={orgId}
          target={{ transaction_id: attaching.id }}
          title={`${attaching.counterparty_name ?? attaching.description ?? 'Lançamento'} · ${formatDay(attaching.occurred_on)} · ${money(attaching.amount)}`}
          onClose={() => setAttaching(null)}
        />
      ) : null}
    </div>
  )
}

const KIND_OPTIONS = [
  { value: 'in' as const, label: 'Entrada (+ dinheiro)' },
  { value: 'out' as const, label: 'Saída (− dinheiro)' },
]

type TransactionSheetProps = {
  orgId: string
  accounts: FinancialAccount[]
  categories: FinancialCategory[]
  /** Venda já escolhida (lançamento feito a partir da venda). */
  saleId?: string
  direction?: 'in' | 'out'
  onClose: () => void
}

/** Lançamento direto: dinheiro que já entrou ou saiu, sem passar por conta a pagar/receber. */
export function TransactionSheet({
  orgId,
  accounts,
  categories,
  saleId,
  direction = 'in',
  onClose,
}: TransactionSheetProps) {
  const queryClient = useQueryClient()
  const salesQuery = useQuery({
    queryKey: financeKeys.sales(orgId),
    queryFn: () => listSales(orgId),
  })
  const [values, setValues] = useState<TransactionFormValues>({
    direction,
    amount: '',
    occurred_on: todayIso(),
    account_id: accounts.find((a) => a.is_default && a.archived_at == null)?.id ?? '',
    payment_method: '',
    description: '',
    category_id: '',
    sale_id: saleId ?? '',
    counterparty_name: '',
    document_number: '',
    notes: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<FormMessage>(null)
  const [busy, setBusy] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const incoming = values.direction === 'in'
  const set = <K extends keyof TransactionFormValues>(key: K, value: TransactionFormValues[K]) =>
    setValues((prev) => ({ ...prev, [key]: value }))

  const notify = useNotify()
  async function save() {
    const parsed = transactionSchema.safeParse(values)
    if (!parsed.success) return setErrors(fieldErrors(parsed.error))
    setErrors({})
    setBusy(true)
    setMessage(null)
    try {
      const transactionId = await createTransaction(orgId, parsed.data)
      track('finance_entry_created', { direction: parsed.data.direction, kind: 'transaction' })
      const failed = await uploadAttachments(orgId, { transaction_id: transactionId }, files)
      await invalidateFinance(queryClient, orgId)
      if (failed > 0) {
        // O lançamento já foi gravado: fecha o formulário para ele não ser criado duas vezes.
        await notify({
          title: 'O lançamento foi criado, mas o comprovante não pôde ser enviado.',
          body: 'Anexe de novo pelo menu da movimentação.',
        })
      }
      onClose()
    } catch (err) {
      setMessage({
        kind: 'error',
        text: friendlyError(err, 'Não foi possível salvar o lançamento.'),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Novo lançamento"
      placement="center"
      footer={
        <ActionRow>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {busy ? 'Salvando…' : 'Criar lançamento'}
          </Button>
        </ActionRow>
      }
    >
      <div className="flex flex-col gap-4">
        <Segmented
          label="Tipo do lançamento"
          options={KIND_OPTIONS}
          value={values.direction}
          onChange={(value) =>
            setValues((prev) => ({ ...prev, direction: value, category_id: '' }))
          }
          tone="light"
          size="lg"
          className="w-full"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyField
            label="Valor"
            value={values.amount}
            error={errors.amount}
            onChange={(e) => set('amount', e.target.value)}
          />
          <TextField
            label="Quando foi"
            type="date"
            value={values.occurred_on}
            error={errors.occurred_on}
            onChange={(e) => set('occurred_on', e.target.value)}
          />
          <AccountSelect
            label="Conta/caixa"
            accounts={accounts}
            showBalance
            value={values.account_id}
            error={errors.account_id}
            onChange={(e) => set('account_id', e.target.value)}
          />
          <PaymentMethodSelect
            label="Forma de pagamento"
            value={values.payment_method}
            onChange={(e) => set('payment_method', e.target.value)}
          />
          <TextField
            label="Descrição"
            placeholder={incoming ? 'Ex.: Venda no balcão' : 'Ex.: Compra de filamento'}
            value={values.description}
            error={errors.description}
            onChange={(e) => set('description', e.target.value)}
            wrapperClassName="sm:col-span-2"
          />
          <SelectField
            label="Categoria"
            value={values.category_id}
            onChange={(e) => set('category_id', e.target.value)}
          >
            <option value="">Sem categoria</option>
            {categories
              .filter((c) => c.direction === values.direction)
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
          </SelectField>
          <TextField
            label={incoming ? 'Cliente (opcional)' : 'Fornecedor (opcional)'}
            value={values.counterparty_name}
            onChange={(e) => set('counterparty_name', e.target.value)}
          />
          <SelectField
            label="Venda (opcional)"
            value={values.sale_id}
            disabled={!!saleId}
            onChange={(e) => set('sale_id', e.target.value)}
            wrapperClassName="sm:col-span-2"
          >
            <option value="">Nenhuma</option>
            {(salesQuery.data ?? [])
              .filter((s) => s.status === 'active' || s.id === saleId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.order_number_snapshot ? `Pedido ${s.order_number_snapshot} · ` : ''}
                  {s.customer_name_snapshot} · {money(s.total_amount)}
                </option>
              ))}
          </SelectField>
          <TextField
            label="Nº do documento (opcional)"
            placeholder="Ex.: NF-12345"
            value={values.document_number}
            onChange={(e) => set('document_number', e.target.value)}
          />
          <TextField
            label="Observações (opcional)"
            value={values.notes}
            onChange={(e) => set('notes', e.target.value)}
          />
        </div>
        <StagedAttachments files={files} onChange={setFiles} />
        <Message message={message} />
      </div>
    </Sheet>
  )
}
