import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/Button'
import { Icon } from '../../components/icons'
import { Badge } from '../../components/ui/Badge'
import { Card, CardHeader } from '../../components/ui/Card'
import type { FinancialAccount } from '../../lib/api/finance'
import { quoteNumber, type Quote } from '../../lib/api/quotes'
import { money } from '../../lib/format'
import { commissionRateLabel } from '../../lib/quotes/commission'
import {
  COMMISSION_STATUS_LABEL,
  commissionStatusOf,
  formatDay,
  soldDay,
  type CommissionTotals,
  type SellerCommissionRow,
} from '../../lib/quotes/commissionReport'
import { useIsWide } from '../../lib/useBreakpoint'
import { Stat } from '../finance/financeShared'

const STATUS_TONE = { pending: 'orange', paid: 'green', cancelled: 'slate' } as const

export function CommissionBadge({ quote }: { quote: Quote }) {
  const status = commissionStatusOf(quote)
  if (!status) return null
  return (
    <Badge tone={STATUS_TONE[status]}>
      {status === 'paid' && quote.commission_paid_at
        ? `Paga em ${formatDay(quote.commission_paid_at)}`
        : COMMISSION_STATUS_LABEL[status]}
    </Badge>
  )
}

/** Total vendido, comissão total, paga e a pagar do período/vendedor filtrados. */
export function CommissionKpis({ totals }: { totals: CommissionTotals }) {
  return (
    <section aria-label="Totais do período" className="flex flex-col gap-2">
      <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
        <Stat label="Total vendido" value={money(totals.sold)} />
        <Stat label="Comissão total" value={money(totals.commission)} />
        <Stat label="Paga" value={money(totals.paid)} tone="good" />
        <Stat label="A pagar" value={money(totals.pending)} tone="warn" />
      </div>
      <p className="text-[13px] text-muted">
        {totals.count} {totals.count === 1 ? 'venda' : 'vendas'} no período
        {totals.cancelledCount > 0
          ? ` · ${totals.cancelledCount} ${totals.cancelledCount === 1 ? 'pedido cancelado' : 'pedidos cancelados'} (fora dos totais)`
          : ''}
      </p>
    </section>
  )
}

function CopyPix({ pix }: { pix: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={() => void navigator.clipboard?.writeText(pix).then(() => setCopied(true))}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-link hover:bg-subtle focus-visible:outline-2 focus-visible:outline-mint-dark max-lg:h-11"
    >
      <Icon name={copied ? 'check' : 'copy'} size={15} />
      {copied ? 'Pix copiado' : 'Copiar Pix'}
    </button>
  )
}

type SellerTableProps = {
  rows: SellerCommissionRow[]
  pixOf: (sellerId: string) => string | null
  canPay: boolean
  onSelectPending: (sellerId: string) => void
}

/** Por vendedor: vendido, comissão, paga e a pagar (tabela no desktop, cards no celular). */
export function SellerCommissionTable({ rows, pixOf, canPay, onSelectPending }: SellerTableProps) {
  const wide = useIsWide()
  return (
    <Card className="overflow-hidden">
      <div className="px-4 pt-4 sm:px-5">
        <CardHeader title="Por vendedor" as="h2" />
      </div>
      {rows.length === 0 ? (
        <p className="px-4 pb-6 text-sm text-muted sm:px-5">Nenhuma venda no período.</p>
      ) : (
        <>
          {wide ? (
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-subtle text-left text-xs text-muted">
                  <th scope="col" className="px-5 py-[11px] font-semibold">
                    Vendedor
                  </th>
                  <th scope="col" className="px-3 py-[11px] text-right font-semibold">
                    Vendido
                  </th>
                  <th scope="col" className="px-3 py-[11px] text-right font-semibold">
                    Comissão
                  </th>
                  <th scope="col" className="px-3 py-[11px] text-right font-semibold">
                    Paga
                  </th>
                  <th scope="col" className="px-3 py-[11px] text-right font-semibold">
                    A pagar
                  </th>
                  <th scope="col" className="px-5 py-[11px]">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const pix = pixOf(row.sellerId)
                  return (
                    <tr key={row.sellerId} className="border-t border-divider">
                      <td className="px-5 py-3 font-semibold text-ink">{row.name}</td>
                      <td className="px-3 py-3 text-right">{money(row.totals.sold)}</td>
                      <td className="px-3 py-3 text-right">{money(row.totals.commission)}</td>
                      <td className="px-3 py-3 text-right text-link-hover">
                        {money(row.totals.paid)}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-warn-ink">
                        {money(row.totals.pending)}
                      </td>
                      <td className="px-5 py-2 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-3">
                          {pix ? <CopyPix pix={pix} /> : null}
                          {canPay && row.totals.pending > 0 ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => onSelectPending(row.sellerId)}
                            >
                              Selecionar a pagar
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ) : (
            <ul className="divide-y divide-divider">
              {rows.map((row) => {
                const pix = pixOf(row.sellerId)
                return (
                  <li key={row.sellerId} className="flex flex-col gap-2 px-4 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-[15px] font-semibold text-ink">
                        {row.name}
                      </span>
                      <span className="shrink-0 text-[13px] text-muted">
                        vendido {money(row.totals.sold)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[13px]">
                      <span>
                        <span className="block text-muted">Comissão</span>
                        <span className="font-semibold">{money(row.totals.commission)}</span>
                      </span>
                      <span>
                        <span className="block text-muted">Paga</span>
                        <span className="font-semibold text-link-hover">
                          {money(row.totals.paid)}
                        </span>
                      </span>
                      <span>
                        <span className="block text-muted">A pagar</span>
                        <span className="font-semibold text-warn-ink">
                          {money(row.totals.pending)}
                        </span>
                      </span>
                    </div>
                    {pix || (canPay && row.totals.pending > 0) ? (
                      <div className="flex flex-wrap gap-3">
                        {pix ? <CopyPix pix={pix} /> : null}
                        {canPay && row.totals.pending > 0 ? (
                          <Button
                            variant="secondary"
                            className="!h-11"
                            onClick={() => onSelectPending(row.sellerId)}
                          >
                            Selecionar a pagar
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </Card>
  )
}

type OrdersProps = {
  quotes: Quote[]
  sellerName: (quote: Quote) => string
  alertOf: (quote: Quote) => string | null
  canPay: boolean
  selected: Set<string>
  onToggle: (quoteId: string) => void
  onToggleAll: (checked: boolean) => void
}

function SelectBox({
  quote,
  selected,
  onToggle,
}: {
  quote: Quote
  selected: Set<string>
  onToggle: (quoteId: string) => void
}) {
  if (quote.commission_status !== 'pending') return <span className="inline-block w-5" />
  return (
    <input
      type="checkbox"
      aria-label={`Selecionar pedido ${quoteNumber(quote)}`}
      checked={selected.has(quote.id)}
      onChange={() => onToggle(quote.id)}
      className="h-5 w-5 accent-mint-dark"
    />
  )
}

/** Pedidos com comissão: seleção (só pendentes) para pagar em lote. */
export function CommissionOrders({
  quotes,
  sellerName,
  alertOf,
  canPay,
  selected,
  onToggle,
  onToggleAll,
}: OrdersProps) {
  const pending = quotes.filter((q) => q.commission_status === 'pending')
  const allChecked = pending.length > 0 && pending.every((q) => selected.has(q.id))
  const wide = useIsWide()
  return (
    <Card className="overflow-hidden">
      <div className="px-4 pt-4 sm:px-5">
        <CardHeader title="Pedidos" as="h2" />
      </div>
      {quotes.length === 0 ? (
        <p className="px-4 pb-6 text-sm text-muted sm:px-5">Nenhum pedido com esses filtros.</p>
      ) : (
        <>
          {wide ? (
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-subtle text-left text-xs text-muted">
                  {canPay ? (
                    <th scope="col" className="w-10 py-[11px] pl-5">
                      <input
                        type="checkbox"
                        aria-label="Selecionar todas a pagar"
                        disabled={pending.length === 0}
                        checked={allChecked}
                        onChange={(e) => onToggleAll(e.target.checked)}
                        className="h-5 w-5 accent-mint-dark"
                      />
                    </th>
                  ) : null}
                  <th scope="col" className="px-3 py-[11px] font-semibold">
                    Pedido
                  </th>
                  <th scope="col" className="px-3 py-[11px] font-semibold">
                    Vendedor
                  </th>
                  <th scope="col" className="px-3 py-[11px] font-semibold">
                    Aceito em
                  </th>
                  <th scope="col" className="px-3 py-[11px] text-right font-semibold">
                    Total
                  </th>
                  <th scope="col" className="px-3 py-[11px] text-right font-semibold">
                    %
                  </th>
                  <th scope="col" className="px-3 py-[11px] text-right font-semibold">
                    Comissão
                  </th>
                  <th scope="col" className="px-5 py-[11px] font-semibold">
                    Situação
                  </th>
                </tr>
              </thead>
              <tbody>
                {quotes.map((quote) => {
                  const alert = alertOf(quote)
                  const cancelled = quote.commission_status === 'cancelled'
                  return (
                    <tr key={quote.id} className="border-t border-divider align-top">
                      {canPay ? (
                        <td className="py-3 pl-5">
                          <SelectBox quote={quote} selected={selected} onToggle={onToggle} />
                        </td>
                      ) : null}
                      <td className="px-3 py-3">
                        <Link
                          to={`/quotes/${quote.id}`}
                          className="font-semibold text-ink hover:underline focus-visible:outline-2 focus-visible:outline-mint-dark"
                        >
                          {quoteNumber(quote)}
                        </Link>
                        <span className="block text-[13px] text-muted">
                          {quote.client_name_snapshot}
                        </span>
                      </td>
                      <td className="px-3 py-3">{sellerName(quote)}</td>
                      <td className="px-3 py-3 text-muted">{formatDay(soldDay(quote))}</td>
                      <td className="px-3 py-3 text-right">{money(quote.commission_base)}</td>
                      <td className="px-3 py-3 text-right text-muted">
                        {quote.commission_rate != null
                          ? commissionRateLabel(quote.commission_rate)
                          : '—'}
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-semibold ${cancelled ? 'text-muted line-through' : 'text-ink'}`}
                      >
                        {money(quote.commission_amount)}
                      </td>
                      <td className="px-5 py-3">
                        <CommissionBadge quote={quote} />
                        {alert ? (
                          <span className="mt-1 flex items-start gap-1 text-xs text-warn-ink">
                            <Icon name="alert" size={13} className="mt-px shrink-0" />
                            {alert}
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ) : (
            <ul className="divide-y divide-divider">
              {quotes.map((quote) => {
                const alert = alertOf(quote)
                const cancelled = quote.commission_status === 'cancelled'
                return (
                  <li key={quote.id} className="flex items-start gap-3 px-4 py-3">
                    {canPay ? (
                      <label className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center">
                        <SelectBox quote={quote} selected={selected} onToggle={onToggle} />
                      </label>
                    ) : null}
                    <Link
                      to={`/quotes/${quote.id}`}
                      className="flex min-w-0 flex-1 flex-col gap-1 rounded focus-visible:outline-2 focus-visible:outline-mint-dark"
                    >
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[15px] font-semibold text-ink">
                          {quoteNumber(quote)} · {quote.client_name_snapshot}
                        </span>
                        <span
                          className={`shrink-0 font-display text-[15px] font-bold ${cancelled ? 'text-muted line-through' : 'text-ink'}`}
                        >
                          {money(quote.commission_amount)}
                        </span>
                      </span>
                      <span className="truncate text-[13px] text-muted">
                        {sellerName(quote)} · {formatDay(soldDay(quote))} ·{' '}
                        {money(quote.commission_base)}
                        {quote.commission_rate != null
                          ? ` × ${commissionRateLabel(quote.commission_rate)}`
                          : ''}
                      </span>
                      <span>
                        <CommissionBadge quote={quote} />
                      </span>
                      {alert ? (
                        <span className="flex items-start gap-1 text-xs text-warn-ink">
                          <Icon name="alert" size={13} className="mt-px shrink-0" />
                          {alert}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </Card>
  )
}

type PayBarProps = {
  count: number
  amount: number
  paidOn: string
  /** Contas ativas e a escolhida: de onde o pagamento sai. */
  accounts: FinancialAccount[]
  accountId: string
  busy: boolean
  onPaidOnChange: (value: string) => void
  onAccountChange: (value: string) => void
  onPay: () => void
  onClear: () => void
}

/** Barra fixa do pagamento em lote. */
export function PayBar({
  count,
  amount,
  paidOn,
  accounts,
  accountId,
  busy,
  onPaidOnChange,
  onAccountChange,
  onPay,
  onClear,
}: PayBarProps) {
  return (
    <div
      role="region"
      aria-label="Pagamento em lote"
      className="fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom))] z-20 border-t border-line-soft bg-white px-4 py-3 shadow-[0_-4px_16px_rgba(10,22,51,.08)] sm:px-8 lg:sticky lg:bottom-4 lg:rounded-[14px] lg:border lg:px-5"
    >
      <div className="grid grid-cols-2 items-end gap-x-3 gap-y-2 lg:flex lg:flex-wrap lg:gap-3">
        <div className="col-span-2 flex min-w-0 flex-1 items-baseline justify-between gap-3 lg:block">
          <p className="text-[15px] font-semibold text-ink">
            {count} {count === 1 ? 'comissão selecionada' : 'comissões selecionadas'} ·{' '}
            {money(amount)}
          </p>
          <button
            type="button"
            onClick={onClear}
            className="shrink-0 text-[13px] text-link hover:underline focus-visible:outline-2 focus-visible:outline-mint-dark"
          >
            Limpar seleção
          </button>
        </div>
        <label className="flex min-w-0 flex-col gap-1 text-xs text-label">
          Data do pagamento
          <input
            type="date"
            value={paidOn}
            onChange={(e) => onPaidOnChange(e.target.value)}
            className="h-11 w-full rounded-lg border border-line-soft px-2 text-base text-ink lg:h-[38px] lg:w-auto lg:text-sm"
          />
        </label>
        {accounts.length > 0 ? (
          <label className="flex min-w-0 flex-col gap-1 text-xs text-label">
            Sai da conta
            <select
              value={accountId}
              onChange={(e) => onAccountChange(e.target.value)}
              className="h-11 w-full rounded-lg border border-line-soft bg-white px-2 text-base text-ink lg:h-[38px] lg:w-auto lg:text-sm"
            >
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <Button
          className="col-span-2 !h-11 lg:!h-[38px]"
          disabled={busy || !paidOn}
          onClick={onPay}
        >
          <Icon name="check" size={16} />
          {busy ? 'Salvando…' : `Marcar ${count} como ${count === 1 ? 'paga' : 'pagas'}`}
        </Button>
      </div>
    </div>
  )
}
