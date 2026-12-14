import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '../../components/Button'
import { SelectField, TextField } from '../../components/TextField'
import { Segmented } from '../../components/ui/Segmented'
import { Sheet } from '../../components/ui/Sheet'
import {
  createInstallments,
  deleteTransaction,
  financeKeys,
  invalidateFinance,
  settleEntry,
  updateEntry,
  type FinancialAccount,
  type FinancialCategory,
  type FinancialEntry,
  type FinancialTransaction,
} from '../../lib/api/finance'
import { listSales, type Sale } from '../../lib/api/sales'
import { uploadAttachments } from '../../lib/api/attachments'
import { friendlyError } from '../../lib/errors'
import { entryOpenAmount } from '../../lib/finance/entries'
import { money } from '../../lib/format'
import { formatDay, todayIso } from '../../lib/quotes/commissionReport'
import {
  entryEditSchema,
  entryHeaderSchema,
  fieldErrors,
  planRowsSchema,
  settlementSchema,
  type EntryEditFormValues,
  type EntryHeaderFormValues,
  type SettlementFormValues,
} from '../../lib/validation/finance'
import { methodLabel, moneyText, type FormMessage } from './financeHelpers'
import { AccountSelect, Message, MoneyField, PaymentMethodSelect, RowAction } from './financeShared'
import { AttachmentList, StagedAttachments } from './attachments/Attachments'
import { PlanEditor } from './PlanEditor'
import { RecurrenceSheet } from './recurrence/RecurrenceSheet'
import { usePlan } from './plan'
import { ActionRow } from '../../components/ui/ActionRow'
import { useConfirm, useNotify } from '../../components/ui/ConfirmDialog'
import { track } from '../../lib/analytics/ga'

type EntryMode = 'plan' | 'recurring'
const MODE_OPTIONS: { value: EntryMode; label: string }[] = [
  { value: 'plan', label: 'Única ou parcelada' },
  { value: 'recurring', label: 'Recorrente' },
]

const DIRECTION_OPTIONS = [
  { value: 'payable' as const, label: 'A pagar' },
  { value: 'receivable' as const, label: 'A receber' },
]

function saleLabel(sale: Sale): string {
  const order = sale.order_number_snapshot ? `Pedido ${sale.order_number_snapshot} · ` : ''
  return `${order}${sale.customer_name_snapshot} · ${money(sale.total_amount)}`
}

type NewEntrySheetProps = {
  orgId: string
  accounts: FinancialAccount[]
  categories: FinancialCategory[]
  /** Venda já escolhida (vindo do pedido ou da tela de vendas): o tipo fica "A receber". */
  sale?: Sale
  direction?: 'receivable' | 'payable'
  /** Total sugerido (p. ex. o que falta prever da venda). */
  suggestedTotal?: number | null
  onClose: () => void
}

/**
 * Nova conta a pagar/receber: à vista ou parcelada, com ou sem venda — ou recorrente (aluguel,
 * internet…), que troca o formulário pelo da recorrência.
 */
export function NewEntrySheet({
  orgId,
  accounts,
  categories,
  sale,
  direction,
  suggestedTotal = null,
  onClose,
}: NewEntrySheetProps) {
  const queryClient = useQueryClient()
  const salesQuery = useQuery({
    queryKey: financeKeys.sales(orgId),
    queryFn: () => listSales(orgId),
    enabled: !sale,
  })
  const defaultAccountId = accounts.find((a) => a.is_default && a.archived_at == null)?.id ?? ''
  const [header, setHeader] = useState<EntryHeaderFormValues>({
    direction: direction ?? (sale ? 'receivable' : 'payable'),
    counterparty_name: direction !== 'payable' && sale ? sale.customer_name_snapshot : '',
    description: '',
    category_id: '',
    sale_id: sale?.id ?? '',
  })
  const plan = usePlan(suggestedTotal, defaultAccountId)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<FormMessage>(null)
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<EntryMode>('plan')
  const receivable = header.direction === 'receivable'
  const sales = sale ? [sale] : (salesQuery.data ?? []).filter((s) => s.status === 'active')
  const set = <K extends keyof EntryHeaderFormValues>(key: K, value: EntryHeaderFormValues[K]) =>
    setHeader((prev) => ({ ...prev, [key]: value }))

  async function save() {
    const parsedHeader = entryHeaderSchema.safeParse(header)
    const parsedRows = planRowsSchema.safeParse(plan.rows)
    if (!parsedHeader.success || !parsedRows.success) {
      return setErrors({
        ...(parsedHeader.success ? {} : fieldErrors(parsedHeader.error)),
        ...(parsedRows.success ? {} : fieldErrors(parsedRows.error)),
      })
    }
    setErrors({})
    setBusy(true)
    setMessage(null)
    try {
      await createInstallments(orgId, parsedHeader.data, parsedRows.data)
      track('finance_entry_created', {
        direction: parsedHeader.data.direction === 'receivable' ? 'in' : 'out',
        kind: 'bill',
      })
      await invalidateFinance(queryClient, orgId)
      onClose()
    } catch (err) {
      setMessage({ kind: 'error', text: friendlyError(err, 'Não foi possível salvar a conta.') })
    } finally {
      setBusy(false)
    }
  }

  // Recorrência não se liga a uma venda: a troca só aparece na conta avulsa.
  const modeSwitch = sale ? null : (
    <Segmented
      label="Como a conta se repete"
      options={MODE_OPTIONS}
      value={mode}
      onChange={setMode}
      tone="light"
      size="lg"
      className="self-start max-sm:w-full"
    />
  )
  if (mode === 'recurring') {
    return (
      <RecurrenceSheet
        orgId={orgId}
        accounts={accounts}
        categories={categories}
        header={modeSwitch}
        onClose={onClose}
      />
    )
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={sale && receivable ? 'Definir recebimento' : 'Nova conta'}
      placement="center"
      wide
      footer={
        <ActionRow>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </ActionRow>
      }
    >
      <div className="flex flex-col gap-4">
        {sale ? (
          <p className="rounded-[10px] bg-ice p-3 text-[13px] text-ink">
            Venda: <strong>{saleLabel(sale)}</strong>
          </p>
        ) : null}
        {modeSwitch}
        {!(sale && direction) ? (
          <Segmented
            label="Tipo da conta"
            options={DIRECTION_OPTIONS}
            value={header.direction}
            onChange={(value) =>
              setHeader((prev) => ({ ...prev, direction: value, category_id: '' }))
            }
            tone="light"
            size="lg"
            className="self-start max-sm:w-full"
          />
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={receivable ? 'Cliente' : 'Fornecedor / favorecido'}
            value={header.counterparty_name}
            onChange={(e) => set('counterparty_name', e.target.value)}
          />
          <SelectField
            label="Categoria"
            value={header.category_id}
            onChange={(e) => set('category_id', e.target.value)}
          >
            <option value="">{receivable && header.sale_id ? 'Vendas' : 'Sem categoria'}</option>
            {categories
              .filter((c) => c.direction === (receivable ? 'in' : 'out'))
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
          </SelectField>
          {!sale ? (
            <SelectField
              label="Venda (opcional)"
              hint="Ligue a conta a uma venda para acompanhar o que entrou e o que ela custou."
              value={header.sale_id}
              onChange={(e) => {
                const picked = sales.find((s) => s.id === e.target.value)
                setHeader((prev) => ({
                  ...prev,
                  sale_id: e.target.value,
                  counterparty_name:
                    picked && prev.direction === 'receivable' && !prev.counterparty_name.trim()
                      ? picked.customer_name_snapshot
                      : prev.counterparty_name,
                }))
              }}
              wrapperClassName="sm:col-span-2"
            >
              <option value="">Nenhuma</option>
              {sales.map((s) => (
                <option key={s.id} value={s.id}>
                  {saleLabel(s)}
                </option>
              ))}
            </SelectField>
          ) : null}
          <TextField
            label="Descrição (opcional)"
            value={header.description}
            onChange={(e) => set('description', e.target.value)}
            wrapperClassName="sm:col-span-2"
          />
        </div>
        <PlanEditor plan={plan} accounts={accounts} receivable={receivable} errors={errors} />
        <Message message={message} />
      </div>
    </Sheet>
  )
}

type SettleSheetProps = {
  orgId: string
  entry: FinancialEntry
  accounts: FinancialAccount[]
  onClose: () => void
}

/** Registrar recebimento/pagamento: total ou parcial, na data e na conta em que aconteceu. */
export function SettleSheet({ orgId, entry, accounts, onClose }: SettleSheetProps) {
  const queryClient = useQueryClient()
  const open = entryOpenAmount(entry)
  const receivable = entry.direction === 'receivable'
  const [values, setValues] = useState<SettlementFormValues>({
    amount: moneyText(open),
    occurred_on: todayIso(),
    account_id:
      accounts.find((a) => a.id === entry.account_id && a.archived_at == null)?.id ??
      accounts.find((a) => a.is_default && a.archived_at == null)?.id ??
      '',
    payment_method: entry.payment_method ?? '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<FormMessage>(null)
  const [busy, setBusy] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const set = (key: keyof SettlementFormValues, value: string) =>
    setValues((prev) => ({ ...prev, [key]: value }))

  const notify = useNotify()
  async function save() {
    const parsed = settlementSchema(open).safeParse(values)
    if (!parsed.success) return setErrors(fieldErrors(parsed.error))
    setErrors({})
    setBusy(true)
    setMessage(null)
    try {
      const transactionId = await settleEntry(entry, parsed.data)
      track('finance_entry_settled', { direction: entry.direction === 'receivable' ? 'in' : 'out' })
      const failed = await uploadAttachments(orgId, { transaction_id: transactionId }, files)
      await invalidateFinance(queryClient, orgId)
      if (failed > 0) {
        // A baixa já foi gravada: fecha o formulário para ela não ser lançada duas vezes.
        await notify({
          title: 'O pagamento foi registrado, mas o comprovante não pôde ser enviado.',
          body: 'Anexe de novo pelo menu da movimentação.',
        })
      }
      onClose()
    } catch (err) {
      setMessage({ kind: 'error', text: friendlyError(err, 'Não foi possível registrar.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={receivable ? 'Registrar recebimento' : 'Registrar pagamento'}
      placement="center"
      fit
      footer={
        <ActionRow>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {busy ? 'Salvando…' : 'Confirmar'}
          </Button>
        </ActionRow>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="rounded-[12px] bg-ice p-4">
          <p className="text-[13px] text-muted">
            <strong className="text-ink">
              {entry.counterparty_name ?? entry.description ?? 'Conta'}
            </strong>{' '}
            · vence em {formatDay(entry.due_date)}
          </p>
          <p className="mt-1 font-display text-[26px] leading-tight font-bold text-ink tabular-nums">
            {money(open)}
          </p>
          <p className="text-[13px] text-muted">
            em aberto{entry.paid_amount > 0 ? ` (de ${money(entry.amount)})` : ''}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {[
              { label: 'Tudo', value: open },
              { label: 'Metade', value: Math.round(open * 50) / 100 },
            ].map((shortcut) => (
              <button
                key={shortcut.label}
                type="button"
                onClick={() => set('amount', moneyText(shortcut.value))}
                className="inline-flex h-11 items-center rounded-full border border-line bg-white px-4 text-[13px] font-semibold text-ink hover:border-mint-dark focus-visible:outline-2 focus-visible:outline-mint-dark lg:h-9"
              >
                {shortcut.label} · {money(shortcut.value)}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyField
            label={receivable ? 'Valor recebido' : 'Valor pago'}
            hint="Pode ser só uma parte: o restante continua em aberto."
            value={values.amount}
            error={errors.amount}
            onChange={(e) => set('amount', e.target.value)}
          />
          <TextField
            label="Data"
            type="date"
            value={values.occurred_on}
            error={errors.occurred_on}
            onChange={(e) => set('occurred_on', e.target.value)}
          />
          <AccountSelect
            label={receivable ? 'Entrou na conta' : 'Saiu da conta'}
            accounts={accounts}
            showBalance
            value={values.account_id}
            error={errors.account_id}
            onChange={(e) => set('account_id', e.target.value)}
          />
          <PaymentMethodSelect
            label="Forma"
            value={values.payment_method}
            onChange={(e) => set('payment_method', e.target.value)}
          />
        </div>
        <StagedAttachments files={files} onChange={setFiles} />
        <Message message={message} />
      </div>
    </Sheet>
  )
}

type EditEntrySheetProps = {
  orgId: string
  entry: FinancialEntry
  accounts: FinancialAccount[]
  categories: FinancialCategory[]
  payments: FinancialTransaction[]
  onClose: () => void
}

/** Detalhes e edição de um título, com os pagamentos já lançados (cada um pode ser desfeito). */
export function EditEntrySheet({
  orgId,
  entry,
  accounts,
  categories,
  payments,
  onClose,
}: EditEntrySheetProps) {
  const queryClient = useQueryClient()
  const receivable = entry.direction === 'receivable'
  const commission = entry.origin === 'commission'
  const [values, setValues] = useState<EntryEditFormValues>({
    counterparty_name: entry.counterparty_name ?? '',
    description: entry.description ?? '',
    amount: moneyText(entry.amount),
    due_date: entry.due_date,
    category_id: entry.category_id ?? '',
    account_id: entry.account_id ?? '',
    payment_method: entry.payment_method ?? '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<FormMessage>(null)
  const [busy, setBusy] = useState(false)
  const set = (key: keyof EntryEditFormValues, value: string) =>
    setValues((prev) => ({ ...prev, [key]: value }))

  async function save() {
    const parsed = entryEditSchema(entry.paid_amount).safeParse(values)
    if (!parsed.success) return setErrors(fieldErrors(parsed.error))
    setErrors({})
    setBusy(true)
    setMessage(null)
    try {
      await updateEntry(entry.id, parsed.data)
      await invalidateFinance(queryClient, orgId)
      onClose()
    } catch (err) {
      setMessage({ kind: 'error', text: friendlyError(err, 'Não foi possível salvar a conta.') })
    } finally {
      setBusy(false)
    }
  }

  const confirm = useConfirm()
  async function undo(payment: FinancialTransaction) {
    const ok = await confirm({
      title: `Desfazer o ${receivable ? 'recebimento' : 'pagamento'} de ${money(payment.amount)}?`,
      body: 'O valor volta a ficar em aberto.',
      confirmLabel: receivable ? 'Desfazer recebimento' : 'Desfazer pagamento',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    setMessage(null)
    try {
      await deleteTransaction(payment.id)
      await invalidateFinance(queryClient, orgId)
      onClose()
    } catch (err) {
      setMessage({ kind: 'error', text: friendlyError(err, 'Não foi possível desfazer.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={receivable ? 'Conta a receber' : 'Conta a pagar'}
      footer={
        <ActionRow>
          <Button variant="secondary" onClick={onClose}>
            Fechar
          </Button>
          <Button disabled={busy || entry.status === 'cancelled'} onClick={() => void save()}>
            {busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </ActionRow>
      }
    >
      <div className="flex flex-col gap-4">
        {commission ? (
          <p className="rounded-[10px] bg-ice p-3 text-[13px] text-ink">
            Comissão de vendedor: o valor acompanha o pedido. Aqui você ajusta vencimento, conta e
            forma de pagamento.
          </p>
        ) : null}
        <TextField
          label={receivable ? 'Cliente' : 'Fornecedor / favorecido'}
          value={values.counterparty_name}
          disabled={commission}
          onChange={(e) => set('counterparty_name', e.target.value)}
        />
        <TextField
          label="Descrição"
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyField
            label="Valor"
            value={values.amount}
            error={errors.amount}
            disabled={commission}
            hint={
              entry.paid_amount > 0
                ? `Já ${receivable ? 'recebido' : 'pago'}: ${money(entry.paid_amount)}`
                : undefined
            }
            onChange={(e) => set('amount', e.target.value)}
          />
          <TextField
            label="Vencimento"
            type="date"
            value={values.due_date}
            error={errors.due_date}
            onChange={(e) => set('due_date', e.target.value)}
          />
          <AccountSelect
            label="Conta prevista"
            accounts={accounts}
            emptyLabel="A definir"
            value={values.account_id}
            onChange={(e) => set('account_id', e.target.value)}
          />
          <PaymentMethodSelect
            label="Forma"
            value={values.payment_method}
            onChange={(e) => set('payment_method', e.target.value)}
          />
        </div>
        <SelectField
          label="Categoria"
          value={values.category_id}
          onChange={(e) => set('category_id', e.target.value)}
        >
          <option value="">Sem categoria</option>
          {categories
            .filter((c) => c.direction === (receivable ? 'in' : 'out'))
            .map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
        </SelectField>

        <section aria-label="Pagamentos lançados" className="flex flex-col gap-2">
          <h3 className="text-[13px] font-semibold text-ink">
            {receivable ? 'Recebimentos' : 'Pagamentos'} lançados
          </h3>
          {payments.length === 0 ? (
            <p className="text-[13px] text-muted">Nenhum até agora.</p>
          ) : (
            <ul className="divide-y divide-divider rounded-[10px] border border-line-soft">
              {payments.map((payment) => (
                <li
                  key={payment.id}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2"
                >
                  <span className="min-w-0 text-[13px]">
                    <span className="font-semibold text-ink">{money(payment.amount)}</span>
                    <span className="text-muted">
                      {' '}
                      · {formatDay(payment.occurred_on)} ·{' '}
                      {accounts.find((a) => a.id === payment.account_id)?.name ?? '—'}
                      {payment.payment_method ? ` · ${methodLabel(payment.payment_method)}` : ''}
                    </span>
                  </span>
                  <RowAction danger disabled={busy} onClick={() => void undo(payment)}>
                    Desfazer
                  </RowAction>
                  <div className="basis-full">
                    <AttachmentList orgId={orgId} target={{ transaction_id: payment.id }} compact />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <AttachmentList
          orgId={orgId}
          target={{ entry_id: entry.id }}
          label="Documentos da conta (boleto, nota fiscal)"
        />
        <Message message={message} />
      </div>
    </Sheet>
  )
}
