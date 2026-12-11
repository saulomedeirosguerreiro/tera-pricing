import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../../components/EmptyState'
import { Icon } from '../../components/icons'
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
  RowAction,
  Stat,
  StatStrip,
} from './financeShared'
import { ActionRow } from '../../components/ui/ActionRow'
import { useConfirm, useNotify } from '../../components/ui/ConfirmDialog'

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
  } else {
    content = (
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-sm">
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
              {listed.map((tx) => {
                const origin = transactionOrigin(tx)
                const incoming = tx.direction === 'in'
                return (
                  <tr key={tx.id} className="border-t border-divider align-top">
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
                        <AttachmentButton
                          count={
                            attachmentsOf(attachmentsQuery.data, { transaction_id: tx.id }).length
                          }
                          onClick={() => setAttaching(tx)}
                        />
                        <RowAction danger onClick={() => void remove(tx)}>
                          {origin === 'received' || origin === 'paid' ? 'Desfazer' : 'Excluir'}
                        </RowAction>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <section
          aria-label="Período"
          className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end"
        >
          <PeriodFilter label="Data" state={period} onChange={setPeriod} />
        </section>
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
                    accountId !== 'all'
                      ? `Conta: ${accounts.find((a) => a.id === accountId)?.name}`
                      : null,
                    categoryId !== 'all'
                      ? `Categoria: ${categories.find((c) => c.id === categoryId)?.name}`
                      : null,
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
          label="Conta"
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          wrapperClassName="lg:w-[200px]"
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
            placeholder="Descrição, cliente, fornecedor ou documento"
            className="h-10 rounded-[9px] border border-line bg-white px-3 text-base font-normal text-ink outline-none focus:border-mint-dark sm:text-sm"
          />
        </label>
      </div>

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
