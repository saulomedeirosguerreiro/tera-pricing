import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Button } from '../../../components/Button'
import { TextAreaField, TextField } from '../../../components/TextField'
import { Sheet } from '../../../components/ui/Sheet'
import { closeCashDay, type CashDay } from '../../../lib/api/cashClosings'
import {
  createTransaction,
  invalidateFinance,
  type FinancialAccount,
  type FinancialCategory,
  type FinancialTransaction,
} from '../../../lib/api/finance'
import { friendlyError } from '../../../lib/errors'
import {
  countedDifference,
  dayAccountLines,
  differenceLabel,
  pendingBefore,
  type DayAccountLine,
} from '../../../lib/finance/closing'
import { transactionTotals } from '../../../lib/finance/entries'
import { money, parseMoneyInput } from '../../../lib/format'
import { formatDay, todayIso } from '../../../lib/quotes/commissionReport'
import { Message, MoneyField } from '../financeShared'
import type { FormMessage } from '../financeHelpers'
import { DayMoves, DayTotals, Figure } from './DayMoves'
import { ActionRow } from '../../../components/ui/ActionRow'

type Props = {
  orgId: string
  initialDay: string
  days: CashDay[]
  accounts: FinancialAccount[]
  categories: FinancialCategory[]
  transactions: FinancialTransaction[]
  onClose: () => void
}

type Counted = Partial<Record<string, { amount: string; note: string }>>

/**
 * Fechar o caixa de um dia: resumo, saldo esperado de cada conta e, se a pessoa quiser, o saldo
 * conferido. Uma diferença pede explicação — ou um lançamento de ajuste, que a zera.
 */
export function CloseDaySheet({
  orgId,
  initialDay,
  days,
  accounts,
  categories,
  transactions,
  onClose,
}: Props) {
  const queryClient = useQueryClient()
  const today = todayIso()
  const [day, setDay] = useState(initialDay)
  const [counted, setCounted] = useState<Counted>({})
  const [notes, setNotes] = useState('')
  const [closeEarlier, setCloseEarlier] = useState(false)
  const [message, setMessage] = useState<FormMessage>(null)
  const [busy, setBusy] = useState(false)

  const dayMoves = useMemo(
    () => transactions.filter((tx) => tx.occurred_on === day),
    [transactions, day],
  )
  const lines = useMemo(
    () => dayAccountLines(accounts, transactions, day),
    [accounts, transactions, day],
  )
  const totals = transactionTotals(dayMoves)
  const earlier = pendingBefore(days, day)
  const alreadyClosed = days.some((d) => d.day === day && d.status === 'closed')
  const future = day > today

  const differenceOf = (line: DayAccountLine) =>
    countedDifference(line.expected, parseMoneyInput(counted[line.accountId]?.amount ?? ''))
  const setLine = (accountId: string, patch: Partial<Counted[string]>) =>
    setCounted((prev) => ({
      ...prev,
      [accountId]: { ...(prev[accountId] ?? { amount: '', note: '' }), ...patch },
    }))

  /** Lança a diferença como "Ajuste de caixa": o saldo esperado passa a bater com o conferido. */
  async function adjust(line: DayAccountLine, difference: number) {
    const direction = difference > 0 ? 'in' : 'out'
    const category = categories.find((c) => c.system_key === `adjustment_${direction}`)
    setBusy(true)
    setMessage(null)
    try {
      await createTransaction(orgId, {
        direction,
        amount: Math.abs(difference),
        occurred_on: day,
        account_id: line.accountId,
        payment_method: null,
        description: 'Ajuste de caixa',
        category_id: category?.id ?? null,
        sale_id: null,
        counterparty_name: null,
        document_number: null,
        notes: counted[line.accountId]?.note.trim() || null,
      })
      await invalidateFinance(queryClient, orgId)
      setMessage({ kind: 'ok', text: `Ajuste de ${money(Math.abs(difference))} lançado.` })
    } catch (err) {
      setMessage({ kind: 'error', text: friendlyError(err, 'Não foi possível lançar o ajuste.') })
    } finally {
      setBusy(false)
    }
  }

  async function finish() {
    const counts = lines.flatMap((line) => {
      const amount = parseMoneyInput(counted[line.accountId]?.amount ?? '')
      if (!Number.isFinite(amount)) return []
      return [
        {
          account_id: line.accountId,
          counted_balance: amount,
          note: counted[line.accountId]?.note.trim() || null,
        },
      ]
    })
    const unexplained = lines.some((line) => {
      const difference = differenceOf(line)
      return difference != null && difference !== 0 && !counted[line.accountId]?.note.trim()
    })
    if (unexplained && !notes.trim()) {
      return setMessage({
        kind: 'error',
        text: 'Há diferença no saldo conferido: explique na observação ou lance o ajuste.',
      })
    }
    setBusy(true)
    setMessage(null)
    try {
      await closeCashDay(orgId, day, counts, notes, closeEarlier)
      await invalidateFinance(queryClient, orgId)
      onClose()
    } catch (err) {
      setMessage({ kind: 'error', text: friendlyError(err, 'Não foi possível fechar o caixa.') })
    } finally {
      setBusy(false)
    }
  }

  const blocked = future || alreadyClosed || (earlier.length > 0 && !closeEarlier)

  return (
    <Sheet
      open
      onClose={onClose}
      title="Fechar caixa"
      placement="center"
      wide
      footer={
        <ActionRow>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={busy || blocked} onClick={() => void finish()}>
            {busy ? 'Fechando…' : `Fechar ${formatDay(day)}`}
          </Button>
        </ActionRow>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-[200px_1fr] sm:items-end">
          <TextField
            label="Dia"
            type="date"
            max={today}
            value={day}
            onChange={(e) => {
              setDay(e.target.value || today)
              setCounted({})
              setCloseEarlier(false)
              setMessage(null)
            }}
          />
          <p className="text-[13px] text-muted">
            Depois de fechado, nada com essa data pode ser lançado, alterado ou excluído até o dia
            ser reaberto.
          </p>
        </div>

        {future ? (
          <p role="alert" className="text-sm text-bad">
            Não dá para fechar um dia que ainda não chegou.
          </p>
        ) : alreadyClosed ? (
          <p role="alert" className="text-sm text-bad">
            O caixa de {formatDay(day)} já está fechado.
          </p>
        ) : null}

        {earlier.length > 0 && !alreadyClosed ? (
          <label className="flex items-start gap-3 rounded-xl border border-[#f3c98b] bg-[#fff7ea] p-3 text-sm text-[#7a4a06]">
            <input
              type="checkbox"
              checked={closeEarlier}
              onChange={(e) => setCloseEarlier(e.target.checked)}
              className="mt-0.5 size-4 shrink-0"
            />
            <span>
              {earlier.length === 1
                ? `O dia ${formatDay(earlier[0])} ainda está sem fechamento.`
                : `${earlier.length} dias anteriores estão sem fechamento (de ${formatDay(earlier[0])} a ${formatDay(earlier[earlier.length - 1])}).`}{' '}
              <strong>Fechar também, sem conferência.</strong> O caixa fecha em ordem para o saldo
              inicial de cada dia ser confiável.
            </span>
          </label>
        ) : null}

        <section aria-label="Resumo do dia" className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-ink">Resumo do dia</h3>
          <DayTotals inflow={totals.inflow} outflow={totals.outflow} />
          <p className="text-xs text-muted">Transferências entre contas não entram no resumo.</p>
        </section>

        <section aria-label="Contas" className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-ink">Conferência por conta (opcional)</h3>
          {lines.length === 0 ? (
            <p className="text-sm text-muted">Nenhuma conta ativa neste dia.</p>
          ) : null}
          {lines.map((line) => {
            const difference = differenceOf(line)
            const off = difference != null && difference !== 0
            return (
              <div key={line.accountId} className="rounded-xl border border-line-soft p-3 sm:p-4">
                <p className="text-[15px] font-semibold text-ink">{line.name}</p>
                <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Figure label="Saldo inicial" value={money(line.opening)} />
                  <Figure label="Entradas" value={money(line.inflow)} />
                  <Figure label="Saídas" value={money(line.outflow)} />
                  <Figure label="Saldo esperado" value={money(line.expected)} strong />
                </dl>
                <div className="mt-3 grid gap-3 sm:grid-cols-[200px_1fr] sm:items-start">
                  <MoneyField
                    label="Saldo conferido"
                    value={counted[line.accountId]?.amount ?? ''}
                    onChange={(e) => setLine(line.accountId, { amount: e.target.value })}
                  />
                  {difference == null ? (
                    <p className="text-[13px] text-muted sm:pt-7">
                      Conte o dinheiro ou confira o extrato e informe o saldo real.
                    </p>
                  ) : off ? (
                    <div className="flex flex-col gap-2">
                      <p className="text-sm font-semibold text-danger sm:pt-7">
                        {differenceLabel(difference)} de {money(Math.abs(difference))}
                      </p>
                      <TextField
                        label="Motivo da diferença"
                        placeholder="Ex.: troco dado a mais"
                        value={counted[line.accountId]?.note ?? ''}
                        onChange={(e) => setLine(line.accountId, { note: e.target.value })}
                      />
                      <div>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => void adjust(line, difference)}
                        >
                          Lançar ajuste de {money(Math.abs(difference))}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm font-semibold text-link-hover sm:pt-7">Confere ✓</p>
                  )}
                </div>
                <div className="mt-3">
                  <DayMoves
                    transactions={dayMoves.filter((tx) => tx.account_id === line.accountId)}
                    categories={categories}
                  />
                </div>
              </div>
            )
          })}
        </section>

        <TextAreaField
          label="Observações (opcional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        <Message message={message} />
      </div>
    </Sheet>
  )
}
