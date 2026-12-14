import { useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Button } from '../../../components/Button'
import { SelectField, TextField } from '../../../components/TextField'
import { Segmented } from '../../../components/ui/Segmented'
import { Sheet } from '../../../components/ui/Sheet'
import {
  invalidateFinance,
  type FinancialAccount,
  type FinancialCategory,
} from '../../../lib/api/finance'
import { createRecurrence, updateRecurrence, type Recurrence } from '../../../lib/api/recurrences'
import { friendlyError } from '../../../lib/errors'
import {
  FREQUENCY_OPTIONS,
  endLabel,
  nextOccurrences,
  scheduleLabel,
  type Frequency,
} from '../../../lib/finance/recurrence'
import { formatDay, todayIso } from '../../../lib/quotes/commissionReport'
import {
  fieldErrors,
  recurrenceSchema,
  type RecurrenceFormValues,
} from '../../../lib/validation/finance'
import { moneyText, type FormMessage } from '../financeHelpers'
import { AccountSelect, Message, MoneyField, PaymentMethodSelect } from '../financeShared'
import { ActionRow } from '../../../components/ui/ActionRow'
import { track } from '../../../lib/analytics/ga'

const DIRECTION_OPTIONS = [
  { value: 'payable' as const, label: 'A pagar' },
  { value: 'receivable' as const, label: 'A receber' },
]

const END_OPTIONS: { value: RecurrenceFormValues['end_kind']; label: string }[] = [
  { value: 'never', label: 'Sem fim' },
  { value: 'date', label: 'Até uma data' },
  { value: 'count', label: 'Nº de vezes' },
]

type Props = {
  orgId: string
  accounts: FinancialAccount[]
  categories: FinancialCategory[]
  /** Editando um modelo que já existe. */
  recurrence?: Recurrence
  /** Conteúdo acima do formulário (a troca "única/parcelada × recorrente" do Nova conta). */
  header?: ReactNode
  onClose: () => void
}

function initialValues(
  recurrence: Recurrence | undefined,
  accountId: string,
): RecurrenceFormValues {
  if (!recurrence) {
    return {
      direction: 'payable',
      counterparty_name: '',
      description: '',
      amount: '',
      category_id: '',
      account_id: accountId,
      payment_method: '',
      frequency: 'monthly',
      start_date: todayIso(),
      end_kind: 'never',
      end_date: '',
      max_occurrences: '',
    }
  }
  return {
    direction: recurrence.direction,
    counterparty_name: recurrence.counterparty_name ?? '',
    description: recurrence.description,
    amount: moneyText(recurrence.amount),
    category_id: recurrence.category_id ?? '',
    account_id: recurrence.account_id ?? '',
    payment_method: recurrence.payment_method ?? '',
    frequency: recurrence.frequency,
    start_date: recurrence.start_date,
    end_kind: recurrence.max_occurrences != null ? 'count' : recurrence.end_date ? 'date' : 'never',
    end_date: recurrence.end_date ?? '',
    max_occurrences: recurrence.max_occurrences != null ? String(recurrence.max_occurrences) : '',
  }
}

/** Conta recorrente: o modelo e a regra de repetição, com a prévia das próximas datas. */
export function RecurrenceSheet({
  orgId,
  accounts,
  categories,
  recurrence,
  header,
  onClose,
}: Props) {
  const queryClient = useQueryClient()
  const [values, setValues] = useState<RecurrenceFormValues>(() =>
    initialValues(
      recurrence,
      accounts.find((a) => a.is_default && a.archived_at == null)?.id ?? '',
    ),
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<FormMessage>(null)
  const [busy, setBusy] = useState(false)
  const receivable = values.direction === 'receivable'
  const set = <K extends keyof RecurrenceFormValues>(key: K, value: RecurrenceFormValues[K]) =>
    setValues((prev) => ({ ...prev, [key]: value }))

  const count = Number(values.max_occurrences)
  const preview = nextOccurrences(
    {
      frequency: values.frequency,
      start_date: values.start_date,
      end_date: values.end_kind === 'date' && values.end_date ? values.end_date : null,
      max_occurrences:
        values.end_kind === 'count' && Number.isInteger(count) && count > 0 ? count : null,
    },
    recurrence ? todayIso() : values.start_date,
    4,
  )

  async function save() {
    const parsed = recurrenceSchema.safeParse(values)
    if (!parsed.success) return setErrors(fieldErrors(parsed.error))
    setErrors({})
    setBusy(true)
    setMessage(null)
    try {
      if (recurrence) await updateRecurrence(recurrence.id, parsed.data)
      else {
        await createRecurrence(orgId, parsed.data)
        track('finance_entry_created', {
          direction: parsed.data.direction === 'receivable' ? 'in' : 'out',
          kind: 'recurrence',
        })
      }
      await invalidateFinance(queryClient, orgId)
      onClose()
    } catch (err) {
      setMessage({
        kind: 'error',
        text: friendlyError(err, 'Não foi possível salvar a recorrência.'),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={recurrence ? 'Editar recorrência' : header ? 'Nova conta' : 'Nova recorrência'}
      placement="center"
      wide
      footer={
        <ActionRow>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {busy ? 'Salvando…' : recurrence ? 'Salvar' : 'Criar recorrência'}
          </Button>
        </ActionRow>
      }
    >
      <div className="flex flex-col gap-4">
        {header}
        <Segmented
          label="Tipo da conta"
          options={DIRECTION_OPTIONS}
          value={values.direction}
          onChange={(value) =>
            setValues((prev) => ({ ...prev, direction: value, category_id: '' }))
          }
          tone="light"
          size="lg"
          className="self-start max-sm:w-full"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Descrição"
            placeholder={receivable ? 'Ex.: Mensalidade' : 'Ex.: Aluguel'}
            value={values.description}
            error={errors.description}
            onChange={(e) => set('description', e.target.value)}
          />
          <TextField
            label={receivable ? 'Cliente (opcional)' : 'Fornecedor / favorecido (opcional)'}
            value={values.counterparty_name}
            onChange={(e) => set('counterparty_name', e.target.value)}
          />
          <MoneyField
            label="Valor de cada conta"
            value={values.amount}
            error={errors.amount}
            onChange={(e) => set('amount', e.target.value)}
          />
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
          <AccountSelect
            label="Conta prevista (opcional)"
            accounts={accounts}
            emptyLabel="Definir na hora"
            value={values.account_id}
            onChange={(e) => set('account_id', e.target.value)}
          />
          <PaymentMethodSelect
            label="Forma (opcional)"
            value={values.payment_method}
            onChange={(e) => set('payment_method', e.target.value)}
          />
        </div>

        <section
          aria-label="Repetição"
          className="flex flex-col gap-4 rounded-xl border border-line-soft p-3 sm:p-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Repete"
              value={values.frequency}
              onChange={(e) => set('frequency', e.target.value as Frequency)}
            >
              {FREQUENCY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Primeiro vencimento"
              hint="Define também o dia das próximas."
              type="date"
              value={values.start_date}
              error={errors.start_date}
              onChange={(e) => set('start_date', e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-end">
            <Segmented
              label="Termina"
              options={END_OPTIONS}
              value={values.end_kind}
              onChange={(value) => set('end_kind', value)}
              tone="light"
              size="lg"
              className="max-sm:w-full"
            />
            {values.end_kind === 'date' ? (
              <TextField
                label="Até"
                type="date"
                min={values.start_date}
                value={values.end_date}
                error={errors.end_date}
                onChange={(e) => set('end_date', e.target.value)}
              />
            ) : values.end_kind === 'count' ? (
              <TextField
                label="Quantas vezes"
                inputMode="numeric"
                value={values.max_occurrences}
                error={errors.max_occurrences}
                onChange={(e) => set('max_occurrences', e.target.value)}
              />
            ) : null}
          </div>
          <p aria-live="polite" className="rounded-[10px] bg-ice p-3 text-[13px] text-ink">
            <strong>{scheduleLabel(values.frequency, values.start_date)}</strong>
            {' · '}
            {endLabel({
              end_date: values.end_kind === 'date' && values.end_date ? values.end_date : null,
              max_occurrences:
                values.end_kind === 'count' && Number.isInteger(count) && count > 0 ? count : null,
            })}
            {preview.length > 0 ? (
              <span className="block text-muted">
                Próximas: {preview.map((date) => formatDay(date)).join(' · ')}
              </span>
            ) : (
              <span className="block text-muted">Sem próximas datas com essa regra.</span>
            )}
          </p>
        </section>

        <p className="text-[13px] text-muted">
          {recurrence
            ? 'A mudança vale para as contas futuras ainda em aberto e sem pagamento. O que já venceu ou foi pago não muda.'
            : 'As contas dos próximos 60 dias entram sozinhas em Contas a pagar/receber; você só dá baixa.'}
        </p>
        <Message message={message} />
      </div>
    </Sheet>
  )
}
