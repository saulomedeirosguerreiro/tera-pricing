import { Button } from '../../components/Button'
import { Icon } from '../../components/icons'
import { SelectField, TextField } from '../../components/TextField'
import type { FinancialAccount } from '../../lib/api/finance'
import { money, parseMoneyInput } from '../../lib/format'
import { AccountSelect, MoneyField, PaymentMethodSelect } from './financeShared'
import { planRowsTotal, type PlanInterval, type usePlan } from './plan'

type PlanEditorProps = {
  plan: ReturnType<typeof usePlan>
  accounts: FinancialAccount[]
  receivable: boolean
  errors: Record<string, string>
}

/** Gerador (total, parcelas, 1º vencimento, intervalo) + as parcelas, ajustáveis uma a uma. */
export function PlanEditor({ plan, accounts, receivable, errors }: PlanEditorProps) {
  const { generator, rows } = plan
  const total = parseMoneyInput(generator.total)
  const sum = planRowsTotal(rows)
  const mismatch = Number.isFinite(total) && total > 0 && Math.abs(sum - total) >= 0.01
  const paidLabel = receivable ? 'Já recebido' : 'Já pago'

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MoneyField
          label="Valor total"
          value={generator.total}
          onChange={(e) => plan.setGenerator({ total: e.target.value })}
        />
        <TextField
          label="Parcelas"
          type="number"
          min={1}
          max={48}
          inputMode="numeric"
          value={generator.count}
          onChange={(e) => plan.setGenerator({ count: e.target.value })}
        />
        <TextField
          label={rows.length > 1 ? '1º vencimento' : 'Vencimento'}
          type="date"
          value={generator.firstDate}
          onChange={(e) => plan.setGenerator({ firstDate: e.target.value })}
        />
        <SelectField
          label="Intervalo"
          value={generator.interval}
          disabled={Number(generator.count) <= 1}
          onChange={(e) => plan.setGenerator({ interval: e.target.value as PlanInterval })}
        >
          <option value="monthly">Mensal</option>
          <option value="15">A cada 15 dias</option>
          <option value="7">A cada 7 dias</option>
        </SelectField>
      </div>

      <ul className="flex flex-col gap-2">
        {rows.map((row, index) => (
          <li key={index} className="rounded-[10px] border border-line-soft p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-ink">
                {rows.length > 1 ? `Parcela ${index + 1} de ${rows.length}` : 'Parcela única'}
              </span>
              {rows.length > 1 ? (
                <button
                  type="button"
                  aria-label={`Remover parcela ${index + 1}`}
                  onClick={() => plan.removeRow(index)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-danger focus-visible:outline-2 focus-visible:outline-mint-dark max-sm:h-11 max-sm:w-11"
                >
                  <Icon name="trash" size={16} />
                </button>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MoneyField
                label="Valor"
                id={`plan-amount-${index}`}
                value={row.amount}
                error={errors[`${index}.amount`]}
                onChange={(e) => plan.setRow(index, { amount: e.target.value })}
              />
              <TextField
                label={row.paid ? 'Data do pagamento' : 'Vencimento'}
                id={`plan-date-${index}`}
                type="date"
                value={row.due_date}
                error={errors[`${index}.due_date`]}
                onChange={(e) => plan.setRow(index, { due_date: e.target.value })}
              />
              <AccountSelect
                label="Conta/caixa"
                id={`plan-account-${index}`}
                accounts={accounts}
                emptyLabel="A definir"
                value={row.account_id}
                error={errors[`${index}.account_id`]}
                onChange={(e) => plan.setRow(index, { account_id: e.target.value })}
              />
              <PaymentMethodSelect
                label="Forma"
                id={`plan-method-${index}`}
                value={row.payment_method}
                onChange={(e) => plan.setRow(index, { payment_method: e.target.value })}
              />
            </div>
            <label className="mt-2 flex min-h-9 items-center gap-2.5 text-[13px] text-ink max-sm:min-h-11">
              <input
                type="checkbox"
                checked={row.paid}
                onChange={(e) => plan.setRow(index, { paid: e.target.checked })}
                className="h-5 w-5 accent-mint-dark"
              />
              {paidLabel} — lança a {receivable ? 'entrada' : 'saída'} na conta agora
            </label>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          size="sm"
          variant="secondary"
          className="max-sm:!h-11"
          onClick={() => plan.addRow()}
        >
          <Icon name="plus" size={14} />
          Adicionar parcela
        </Button>
        <p className={`text-[13px] ${mismatch ? 'font-semibold text-[#8a3d0c]' : 'text-muted'}`}>
          Soma das parcelas: {money(sum)}
          {mismatch ? ` · total informado ${money(total)}` : ''}
        </p>
      </div>
      {errors[''] ? <p className="text-xs text-bad">{errors['']}</p> : null}
    </div>
  )
}
