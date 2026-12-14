import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { ErrorState, LoadingBlock } from '../../components/EmptyState'
import { canSeeCosts } from '../../components/layout/nav'
import { SelectField } from '../../components/TextField'
import { PageBody, PageHeader } from '../../components/ui/PageHeader'
import { Segmented } from '../../components/ui/Segmented'
import { markCommissionsPaid } from '../../lib/api/commissions'
import { financeKeys, invalidateFinance, listAccounts } from '../../lib/api/finance'
import { listQuoteItemTotalsByQuote, listQuotes, type Quote } from '../../lib/api/quotes'
import { listSellers } from '../../lib/api/sellers'
import { friendlyError } from '../../lib/errors'
import { useOrg } from '../../lib/org/OrgProvider'
import { commissionAmount } from '../../lib/quotes/commission'
import {
  commissionStatusOf,
  commissionTotals,
  commissionsBySeller,
  inPeriod,
  paidCommissionAlert,
  periodRange,
  todayIso,
  type CommissionStatus,
  type PeriodKey,
} from '../../lib/quotes/commissionReport'
import { commissionBaseOfQuote } from '../customers/customerStats'
import { CommissionKpis, CommissionOrders, PayBar, SellerCommissionTable } from './CommissionParts'
import { track } from '../../lib/analytics/ga'

const PERIOD_OPTIONS: { value: PeriodKey; label: string }[] = [
  { value: 'this-month', label: 'Este mês' },
  { value: 'last-month', label: 'Mês passado' },
  { value: 'this-year', label: 'Este ano' },
  { value: 'custom', label: 'Período' },
]

type StatusFilter = 'all' | CommissionStatus
const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'pending', label: 'A pagar' },
  { value: 'paid', label: 'Pagas' },
  { value: 'cancelled', label: 'Canceladas' },
]

/** Relatório e pagamento de comissões: por vendedor e período (data em que o pedido foi aceito). */
export default function CommissionsPage() {
  const { activeMembership } = useOrg()
  const org = activeMembership?.organization
  const canPay = canSeeCosts(activeMembership?.role)
  const queryClient = useQueryClient()

  const [sellerId, setSellerId] = useState('all')
  const [period, setPeriod] = useState<PeriodKey>('this-month')
  const [custom, setCustom] = useState(() => periodRange('this-month'))
  const [status, setStatus] = useState<StatusFilter>('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [paidOn, setPaidOn] = useState(todayIso)
  const [accountId, setAccountId] = useState('')
  const [paying, setPaying] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const quotesQuery = useQuery({
    queryKey: ['quotes', org?.id],
    queryFn: () => listQuotes(org!.id),
    enabled: !!org,
  })
  const sellersQuery = useQuery({
    queryKey: ['sellers', org?.id],
    queryFn: () => listSellers(org!.id),
    enabled: !!org,
  })

  // De onde o pagamento sai: só quem pode pagar enxerga as contas.
  const accountsQuery = useQuery({
    queryKey: financeKeys.accounts(org?.id),
    queryFn: () => listAccounts(org!.id),
    enabled: !!org && canPay,
  })
  const payAccounts = (accountsQuery.data ?? []).filter((a) => a.archived_at == null)
  const payFrom = accountId || (payAccounts.find((a) => a.is_default)?.id ?? '')

  const withCommission = useMemo(
    () => (quotesQuery.data ?? []).filter((q) => commissionStatusOf(q) != null),
    [quotesQuery.data],
  )
  // Itens só servem para o alerta de comissão paga com pedido alterado depois.
  const paidIds = useMemo(
    () => withCommission.filter((q) => q.commission_status === 'paid').map((q) => q.id),
    [withCommission],
  )
  const totalsQuery = useQuery({
    queryKey: ['quote-item-totals', org?.id, paidIds],
    queryFn: () => listQuoteItemTotalsByQuote(paidIds),
    enabled: !!org && paidIds.length > 0,
  })

  const range = period === 'custom' ? custom : periodRange(period)
  const inScope = useMemo(
    () =>
      withCommission
        .filter((q) => sellerId === 'all' || q.seller_id === sellerId)
        .filter((q) => inPeriod(q, range.from, range.to))
        .sort((a, b) => (b.sold_at ?? '').localeCompare(a.sold_at ?? '')),
    [withCommission, sellerId, range.from, range.to],
  )
  const listed = useMemo(
    () => (status === 'all' ? inScope : inScope.filter((q) => q.commission_status === status)),
    [inScope, status],
  )

  if (!org) return null
  const orgId = org.id
  const sellers = sellersQuery.data ?? []
  const sellerName = (quote: Quote) =>
    sellers.find((s) => s.id === quote.seller_id)?.name ?? quote.seller_name_snapshot ?? '—'
  const totals = commissionTotals(inScope)
  const bySeller = commissionsBySeller(inScope, (_id, quote) => sellerName(quote))
  const itemTotals = totalsQuery.data
  const alertOf = (quote: Quote) =>
    quote.commission_status === 'paid' && itemTotals
      ? paidCommissionAlert(
          quote,
          commissionAmount(
            commissionBaseOfQuote(quote, itemTotals, org.default_model_rate),
            quote.commission_rate,
          ),
        )
      : null

  // Só o que está visível e pendente conta (filtros mudam → seleção some do que saiu da tela).
  const selectable = new Map(
    listed.filter((q) => q.commission_status === 'pending').map((q) => [q.id, q]),
  )
  const chosen = [...selected].filter((id) => selectable.has(id))
  const chosenAmount =
    Math.round(
      chosen.reduce((sum, id) => sum + (selectable.get(id)?.commission_amount ?? 0), 0) * 100,
    ) / 100

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function selectPendingOf(id: string) {
    setStatus('all')
    setSelected(
      new Set(
        inScope
          .filter((q) => q.seller_id === id && q.commission_status === 'pending')
          .map((q) => q.id),
      ),
    )
  }

  async function pay() {
    setPaying(true)
    setMessage(null)
    try {
      const count = await markCommissionsPaid(chosen, paidOn, payFrom)
      track('commission_paid', { count })
      setSelected(new Set())
      setMessage({
        kind: 'ok',
        text: `${count} ${count === 1 ? 'comissão marcada como paga' : 'comissões marcadas como pagas'}.`,
      })
      await invalidateFinance(queryClient, orgId)
    } catch (err) {
      setMessage({
        kind: 'error',
        text: friendlyError(err, 'Não foi possível registrar o pagamento.'),
      })
    } finally {
      setPaying(false)
    }
  }

  let content
  if (quotesQuery.isLoading) {
    content = <LoadingBlock />
  } else if (quotesQuery.isError) {
    content = <ErrorState onRetry={() => void quotesQuery.refetch()} />
  } else {
    content = (
      <div className={`flex flex-col gap-4 ${chosen.length > 0 ? 'max-lg:pb-36' : ''}`}>
        <CommissionKpis totals={totals} />
        <SellerCommissionTable
          rows={bySeller}
          pixOf={(id) => sellers.find((s) => s.id === id)?.pix_key ?? null}
          canPay={canPay}
          onSelectPending={selectPendingOf}
        />
        <div className="flex flex-col gap-3">
          <div className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <Segmented
              label="Situação da comissão"
              options={STATUS_OPTIONS}
              value={status}
              onChange={setStatus}
              tone="light"
              size="lg"
              className="max-sm:min-w-full"
            />
          </div>
          <CommissionOrders
            quotes={listed}
            sellerName={sellerName}
            alertOf={alertOf}
            canPay={canPay}
            selected={new Set(chosen)}
            onToggle={toggle}
            onToggleAll={(checked) => setSelected(checked ? new Set(selectable.keys()) : new Set())}
          />
        </div>
        {message ? (
          <p
            role={message.kind === 'error' ? 'alert' : 'status'}
            className={`text-sm ${message.kind === 'error' ? 'text-bad' : 'text-link-hover'}`}
          >
            {message.text}
          </p>
        ) : null}
        {canPay && chosen.length > 0 ? (
          <PayBar
            count={chosen.length}
            amount={chosenAmount}
            paidOn={paidOn}
            accounts={payAccounts}
            accountId={payFrom}
            busy={paying}
            onPaidOnChange={setPaidOn}
            onAccountChange={setAccountId}
            onPay={() => void pay()}
            onClear={() => setSelected(new Set())}
          />
        ) : null}
      </div>
    )
  }

  return (
    <PageBody>
      <PageHeader title="Comissões" subtitle="Vendas aceitas por vendedor e pagamentos" />
      <section
        aria-label="Filtros"
        className="mb-4 flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end"
      >
        <SelectField
          label="Vendedor"
          value={sellerId}
          onChange={(e) => setSellerId(e.target.value)}
          className="max-sm:text-base"
          wrapperClassName="lg:w-[260px]"
        >
          <option value="all">Todos os vendedores</option>
          {sellers.map((seller) => (
            <option key={seller.id} value={seller.id}>
              {seller.name}
            </option>
          ))}
        </SelectField>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-label">Período (data do aceite)</span>
          <div className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <Segmented
              label="Período"
              options={PERIOD_OPTIONS}
              value={period}
              onChange={setPeriod}
              tone="light"
              size="lg"
              className="max-sm:min-w-full"
            />
          </div>
        </div>
        {period === 'custom' ? (
          <div className="flex gap-3">
            <label className="flex flex-1 flex-col gap-1.5 text-[13px] font-medium text-label">
              De
              <input
                type="date"
                value={custom.from}
                max={custom.to}
                onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
                className="h-11 rounded-[9px] border border-line-soft px-2 text-base font-normal text-ink lg:text-sm"
              />
            </label>
            <label className="flex flex-1 flex-col gap-1.5 text-[13px] font-medium text-label">
              Até
              <input
                type="date"
                value={custom.to}
                min={custom.from}
                onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
                className="h-11 rounded-[9px] border border-line-soft px-2 text-base font-normal text-ink lg:text-sm"
              />
            </label>
          </div>
        ) : null}
      </section>
      {content}
    </PageBody>
  )
}
