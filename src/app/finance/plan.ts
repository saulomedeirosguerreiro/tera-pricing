import { useState } from 'react'
import { addDays, addMonths, splitAmount } from '../../lib/finance/installments'
import { parseMoneyInput } from '../../lib/format'
import { todayIso } from '../../lib/quotes/commissionReport'
import type { PlanRowFormValues } from '../../lib/validation/finance'
import { moneyText } from './financeHelpers'

export type PlanInterval = 'monthly' | '15' | '7'
export type PlanGenerator = {
  total: string
  count: string
  firstDate: string
  interval: PlanInterval
}
export type PlanState = { generator: PlanGenerator; rows: PlanRowFormValues[] }

function generate(generator: PlanGenerator, accountId: string): PlanRowFormValues[] {
  const count = Math.min(48, Math.max(1, Math.trunc(Number(generator.count)) || 1))
  const amounts = splitAmount(parseMoneyInput(generator.total), count)
  if (amounts.length === 0 || !generator.firstDate) {
    return [
      {
        amount: '',
        due_date: generator.firstDate,
        account_id: accountId,
        payment_method: '',
        paid: false,
      },
    ]
  }
  return amounts.map((amount, i) => ({
    amount: moneyText(amount),
    due_date:
      generator.interval === 'monthly'
        ? addMonths(generator.firstDate, i)
        : addDays(generator.firstDate, i * Number(generator.interval)),
    account_id: accountId,
    payment_method: '',
    paid: false,
  }))
}

/**
 * Plano de parcelas de um título: total, nº de parcelas, 1º vencimento e intervalo geram as
 * linhas; depois cada linha pode ser ajustada à mão (valor, data, conta, já pago). Mexer de novo
 * no gerador refaz as linhas.
 */
export function usePlan(initialTotal: number | null, defaultAccountId: string) {
  const [state, setState] = useState<PlanState>(() => {
    const generator: PlanGenerator = {
      total: initialTotal != null && initialTotal > 0 ? moneyText(initialTotal) : '',
      count: '1',
      firstDate: todayIso(),
      interval: 'monthly',
    }
    return { generator, rows: generate(generator, defaultAccountId) }
  })

  return {
    ...state,
    setGenerator(patch: Partial<PlanGenerator>) {
      setState((prev) => {
        const generator = { ...prev.generator, ...patch }
        return {
          generator,
          rows: generate(generator, prev.rows[0]?.account_id ?? defaultAccountId),
        }
      })
    },
    setRow(index: number, patch: Partial<PlanRowFormValues>) {
      setState((prev) => ({
        ...prev,
        rows: prev.rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
      }))
    },
    addRow() {
      setState((prev) => {
        const last = prev.rows[prev.rows.length - 1]
        return {
          ...prev,
          rows: [
            ...prev.rows,
            {
              amount: '',
              due_date: last?.due_date ? addMonths(last.due_date, 1) : todayIso(),
              account_id: last?.account_id ?? defaultAccountId,
              payment_method: last?.payment_method ?? '',
              paid: false,
            },
          ],
        }
      })
    },
    removeRow(index: number) {
      setState((prev) => ({ ...prev, rows: prev.rows.filter((_, i) => i !== index) }))
    },
  }
}

export function planRowsTotal(rows: PlanRowFormValues[]): number {
  return (
    rows.reduce((sum, row) => {
      const value = parseMoneyInput(row.amount)
      return sum + (Number.isFinite(value) ? Math.round(value * 100) : 0)
    }, 0) / 100
  )
}
