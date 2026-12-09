import type { FinancialCategory, FinancialTransaction } from '../../../lib/api/finance'
import { TRANSACTION_ORIGIN_LABEL, transactionOrigin } from '../../../lib/finance/entries'
import { money } from '../../../lib/format'
import { methodLabel } from '../financeHelpers'

/** Lançamentos de uma conta no dia, recolhidos: abre quem quer conferir linha a linha. */
export function DayMoves({
  transactions,
  categories,
}: {
  transactions: FinancialTransaction[]
  categories: FinancialCategory[]
}) {
  if (transactions.length === 0) {
    return <p className="text-[13px] text-muted">Sem lançamentos neste dia.</p>
  }
  return (
    <details className="group">
      <summary className="cursor-pointer text-[13px] font-medium text-link select-none hover:underline">
        {transactions.length === 1 ? '1 lançamento' : `${transactions.length} lançamentos`}
      </summary>
      <ul className="mt-2 divide-y divide-divider rounded-lg border border-line-soft">
        {transactions.map((tx) => {
          const incoming = tx.direction === 'in'
          const detail = [
            categories.find((c) => c.id === tx.category_id)?.name,
            tx.payment_method ? methodLabel(tx.payment_method) : null,
            TRANSACTION_ORIGIN_LABEL[transactionOrigin(tx)],
          ]
            .filter(Boolean)
            .join(' · ')
          return (
            <li key={tx.id} className="flex items-start justify-between gap-3 px-3 py-2">
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-ink">
                  {tx.counterparty_name ?? tx.description ?? 'Lançamento'}
                </span>
                <span className="block text-xs text-muted">{detail}</span>
              </span>
              <span
                className={`text-sm font-semibold whitespace-nowrap ${incoming ? 'text-link-hover' : 'text-danger'}`}
              >
                {incoming ? '+ ' : '− '}
                {money(tx.amount)}
              </span>
            </li>
          )
        })}
      </ul>
    </details>
  )
}

/** Entradas, saídas e líquido do dia, lado a lado. */
export function DayTotals({ inflow, outflow }: { inflow: number; outflow: number }) {
  const net = Math.round((inflow - outflow) * 100) / 100
  const cell = 'rounded-xl border p-3 text-center'
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      <div className={`${cell} border-mint/60 bg-mint/10`}>
        <p className="text-xs text-muted">Entradas</p>
        <p className="mt-0.5 text-[15px] font-bold text-link-hover sm:text-[17px]">
          {money(inflow)}
        </p>
      </div>
      <div className={`${cell} border-bad/30 bg-bad/5`}>
        <p className="text-xs text-muted">Saídas</p>
        <p className="mt-0.5 text-[15px] font-bold text-danger sm:text-[17px]">{money(outflow)}</p>
      </div>
      <div className={`${cell} border-line-soft bg-subtle`}>
        <p className="text-xs text-muted">Líquido</p>
        <p
          className={`mt-0.5 text-[15px] font-bold sm:text-[17px] ${net < 0 ? 'text-danger' : 'text-ink'}`}
        >
          {net > 0 ? '+ ' : net < 0 ? '− ' : ''}
          {money(Math.abs(net))}
        </p>
      </div>
    </div>
  )
}

/** Uma linha "rótulo — valor" dos retratos por conta. */
export function Figure({
  label,
  value,
  strong = false,
}: {
  label: string
  value: string
  strong?: boolean
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`truncate text-sm ${strong ? 'font-bold text-ink' : 'font-medium text-ink'}`}>
        {value}
      </dd>
    </div>
  )
}
