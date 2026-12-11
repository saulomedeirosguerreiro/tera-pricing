import { forwardRef, type ComponentProps, type ReactNode } from 'react'
import { SelectField, TextField } from '../../components/TextField'
import { Segmented } from '../../components/ui/Segmented'
import type { FinancialAccount } from '../../lib/api/finance'
import { money } from '../../lib/format'
import type { FinancePeriod, FormMessage, PeriodState } from './financeHelpers'
import { PAYMENT_METHOD_PRESETS } from '../../lib/quotes/paymentMethods'

/** Campo de valor em reais: texto com teclado numérico; a leitura é do parseMoneyInput. */
export const MoneyField = forwardRef<HTMLInputElement, ComponentProps<typeof TextField>>(
  function MoneyField(props, ref) {
    return (
      <TextField ref={ref} inputMode="decimal" placeholder="0,00" autoComplete="off" {...props} />
    )
  },
)

type AccountSelectProps = Omit<ComponentProps<typeof SelectField>, 'children'> & {
  accounts: FinancialAccount[]
  emptyLabel?: string
  showBalance?: boolean
}

/** Só contas ativas; a conta já escolhida continua na lista mesmo se foi arquivada depois. */
export function AccountSelect({
  accounts,
  emptyLabel = 'Selecione…',
  showBalance = false,
  value,
  ...props
}: AccountSelectProps) {
  return (
    <SelectField value={value} {...props}>
      <option value="">{emptyLabel}</option>
      {accounts
        .filter((account) => account.archived_at == null || account.id === value)
        .map((account) => (
          <option key={account.id} value={account.id}>
            {account.name}
            {showBalance ? ` — ${money(account.balance)}` : ''}
          </option>
        ))}
    </SelectField>
  )
}

export function PaymentMethodSelect(props: Omit<ComponentProps<typeof SelectField>, 'children'>) {
  return (
    <SelectField {...props}>
      <option value="">Não informado</option>
      {PAYMENT_METHOD_PRESETS.map((preset) => (
        <option key={preset.key} value={preset.key}>
          {preset.label}
        </option>
      ))}
      <option value="cash">Dinheiro</option>
    </SelectField>
  )
}

export function Message({ message }: { message: FormMessage }) {
  if (!message) return null
  return (
    <p
      role={message.kind === 'error' ? 'alert' : 'status'}
      className={`text-sm ${message.kind === 'error' ? 'text-bad' : 'text-link-hover'}`}
    >
      {message.text}
    </p>
  )
}

const PERIOD_OPTIONS: { value: FinancePeriod; label: string }[] = [
  { value: 'this-month', label: 'Este mês' },
  { value: 'last-month', label: 'Mês passado' },
  { value: 'this-year', label: 'Este ano' },
  { value: 'all', label: 'Tudo' },
  { value: 'custom', label: 'Período' },
]

const dateInputClass =
  'h-11 rounded-[9px] border border-line-soft px-2 text-base font-normal text-ink lg:text-sm'

export function PeriodFilter({
  label,
  state,
  onChange,
}: {
  label: string
  state: PeriodState
  onChange: (state: PeriodState) => void
}) {
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium text-label">{label}</span>
        <div className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <Segmented
            label={label}
            options={PERIOD_OPTIONS}
            value={state.key}
            onChange={(key) => onChange({ ...state, key })}
            tone="light"
            size="lg"
            className="max-sm:min-w-full"
          />
        </div>
      </div>
      {state.key === 'custom' ? (
        <div className="flex gap-3">
          <label className="flex flex-1 flex-col gap-1.5 text-[13px] font-medium text-label">
            De
            <input
              type="date"
              value={state.custom.from}
              max={state.custom.to}
              onChange={(e) =>
                onChange({ ...state, custom: { ...state.custom, from: e.target.value } })
              }
              className={dateInputClass}
            />
          </label>
          <label className="flex flex-1 flex-col gap-1.5 text-[13px] font-medium text-label">
            Até
            <input
              type="date"
              value={state.custom.to}
              min={state.custom.from}
              onChange={(e) =>
                onChange({ ...state, custom: { ...state.custom, to: e.target.value } })
              }
              className={dateInputClass}
            />
          </label>
        </div>
      ) : null}
    </>
  )
}

/** Faixa de totais no topo de cada aba. No celular é uma linha só, que rola de lado. */
export function StatStrip({ children, label = 'Totais' }: { children: ReactNode; label?: string }) {
  return (
    <section
      aria-label={label}
      className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4"
    >
      {children}
    </section>
  )
}

export function Stat({
  label,
  value,
  tone,
}: {
  label: string
  value: ReactNode
  tone?: 'good' | 'bad' | 'warn'
}) {
  const color =
    tone === 'good'
      ? 'text-link-hover'
      : tone === 'bad'
        ? 'text-danger'
        : tone === 'warn'
          ? 'text-warn-ink'
          : 'text-ink'
  return (
    <div className="min-w-0 shrink-0 rounded-[14px] border border-line-soft bg-white px-4 py-3 max-sm:min-w-[9.5rem] sm:p-4">
      <p className="text-[13px] whitespace-nowrap text-muted">{label}</p>
      <p
        className={`mt-1 font-display text-[18px] leading-tight font-bold whitespace-nowrap tabular-nums sm:text-[20px] xl:text-[24px] ${color}`}
      >
        {value}
      </p>
    </div>
  )
}

/** Ação de linha: texto pequeno, alvo de toque de 44 px no celular. */
export function RowAction({
  children,
  danger = false,
  ...props
}: ComponentProps<'button'> & { danger?: boolean }) {
  return (
    <button
      type="button"
      className={`inline-flex h-9 items-center rounded-lg px-2 text-[13px] font-medium hover:bg-subtle focus-visible:outline-2 focus-visible:outline-mint-dark disabled:opacity-50 max-lg:h-11 ${danger ? 'text-danger' : 'text-link'}`}
      {...props}
    >
      {children}
    </button>
  )
}
