import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '../../../components/Button'
import { ErrorState, LoadingBlock } from '../../../components/EmptyState'
import { TextAreaField } from '../../../components/TextField'
import { Sheet } from '../../../components/ui/Sheet'
import { listClosingAccounts, reopenCashDay, type CashDay } from '../../../lib/api/cashClosings'
import {
  financeKeys,
  invalidateFinance,
  type FinancialAccount,
  type FinancialCategory,
  type FinancialTransaction,
} from '../../../lib/api/finance'
import { friendlyError } from '../../../lib/errors'
import { differenceLabel, reopenCount } from '../../../lib/finance/closing'
import { money } from '../../../lib/format'
import { formatDay } from '../../../lib/quotes/commissionReport'
import { Message } from '../financeShared'
import { closingExport } from '../../../lib/finance/export'
import { ExportMenu } from '../export/ExportMenu'
import { methodLabel, useCompanyName, type FormMessage } from '../financeHelpers'
import { DayMoves, DayTotals, Figure } from './DayMoves'
import { ActionRow } from '../../../components/ui/ActionRow'

type Props = {
  orgId: string
  day: CashDay
  days: CashDay[]
  accounts: FinancialAccount[]
  categories: FinancialCategory[]
  transactions: FinancialTransaction[]
  onClose: () => void
}

function moment(value: string | null): string {
  if (!value) return '—'
  return new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

/** O retrato de um dia fechado, como foi guardado, e a reabertura. */
export function ClosingDetailSheet({
  orgId,
  day,
  days,
  accounts,
  categories,
  transactions,
  onClose,
}: Props) {
  const queryClient = useQueryClient()
  const company = useCompanyName()
  const snapshot = useQuery({
    queryKey: financeKeys.closingAccounts(day.closing_id),
    queryFn: () => listClosingAccounts(day.closing_id!),
    enabled: !!day.closing_id,
  })
  const [reopening, setReopening] = useState(false)
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState<FormMessage>(null)
  const [busy, setBusy] = useState(false)
  const dayMoves = transactions.filter((tx) => tx.occurred_on === day.day)
  const affected = reopenCount(days, day.day)

  async function reopen() {
    if (!reason.trim()) {
      return setMessage({ kind: 'error', text: 'Informe o motivo da reabertura.' })
    }
    setBusy(true)
    setMessage(null)
    try {
      await reopenCashDay(orgId, day.day, reason)
      await invalidateFinance(queryClient, orgId)
      onClose()
    } catch (err) {
      setMessage({ kind: 'error', text: friendlyError(err, 'Não foi possível reabrir o caixa.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={`Fechamento de ${formatDay(day.day)}`}
      placement="center"
      wide
      footer={
        <ActionRow>
          {reopening ? (
            <>
              <Button variant="secondary" onClick={() => setReopening(false)}>
                Voltar
              </Button>
              <Button variant="danger" disabled={busy} onClick={() => void reopen()}>
                {busy ? 'Reabrindo…' : 'Confirmar reabertura'}
              </Button>
            </>
          ) : (
            <>
              <ExportMenu
                formats={['pdf']}
                label="Baixar"
                disabled={!snapshot.isSuccess}
                build={() =>
                  closingExport(
                    day,
                    snapshot.data ?? [],
                    dayMoves,
                    { accounts, categories, methodLabel },
                    company,
                  )
                }
              />
              <Button variant="secondary" onClick={() => setReopening(true)}>
                Reabrir caixa
              </Button>
              <Button onClick={onClose}>Fechar</Button>
            </>
          )}
        </ActionRow>
      }
    >
      <div className="flex flex-col gap-5">
        <section aria-label="Resumo do dia" className="flex flex-col gap-2">
          <DayTotals inflow={day.total_in} outflow={day.total_out} />
          <p className="text-xs text-muted">
            Fechado em {moment(day.closed_at)} ·{' '}
            {day.transaction_count === 1 ? '1 lançamento' : `${day.transaction_count} lançamentos`}
            {' · '}transferências entre contas não entram no resumo.
          </p>
        </section>

        <section aria-label="Contas" className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-ink">Saldo por conta</h3>
          {snapshot.isLoading ? <LoadingBlock /> : null}
          {snapshot.isError ? <ErrorState onRetry={() => void snapshot.refetch()} /> : null}
          {(snapshot.data ?? []).map((line) => (
            <div key={line.id} className="rounded-xl border border-line-soft p-3 sm:p-4">
              <p className="text-[15px] font-semibold text-ink">{line.account_name}</p>
              <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Figure label="Saldo inicial" value={money(line.opening_balance)} />
                <Figure label="Entradas" value={money(line.total_in)} />
                <Figure label="Saídas" value={money(line.total_out)} />
                <Figure label="Saldo esperado" value={money(line.expected_balance)} strong />
              </dl>
              {line.counted_balance != null && line.difference != null ? (
                <p
                  className={`mt-2 text-sm ${line.difference === 0 ? 'text-link-hover' : 'text-danger'}`}
                >
                  Conferido: <strong>{money(line.counted_balance)}</strong> ·{' '}
                  {line.difference === 0
                    ? 'confere'
                    : `${differenceLabel(line.difference).toLowerCase()} de ${money(Math.abs(line.difference))}`}
                  {line.note ? ` — ${line.note}` : ''}
                </p>
              ) : (
                <p className="mt-2 text-[13px] text-muted">Saldo não conferido.</p>
              )}
              <div className="mt-3">
                <DayMoves
                  transactions={dayMoves.filter((tx) => tx.account_id === line.account_id)}
                  categories={categories}
                />
              </div>
            </div>
          ))}
        </section>

        {day.notes ? (
          <section aria-label="Observações" className="rounded-xl bg-subtle p-3 text-sm text-ink">
            <p className="text-xs text-muted">Observações</p>
            {day.notes}
          </section>
        ) : null}

        {reopening ? (
          <section
            aria-label="Reabrir caixa"
            className="flex flex-col gap-3 rounded-xl border border-[#f3c98b] bg-[#fff7ea] p-3"
          >
            <p className="text-sm text-[#7a4a06]">
              {affected > 1
                ? `Reabrir este dia reabre também os ${affected - 1} dia(s) fechado(s) depois dele, porque o saldo inicial deles depende deste.`
                : 'Depois de corrigir o que precisa, feche o dia de novo.'}{' '}
              A reabertura fica registrada.
            </p>
            <TextAreaField
              label="Motivo da reabertura"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex.: recebimento lançado com valor errado"
            />
          </section>
        ) : null}
        <Message message={message} />
      </div>
    </Sheet>
  )
}
