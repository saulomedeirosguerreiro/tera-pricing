import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState } from '../../components/EmptyState'
import { listCustomers } from '../../lib/api/customers'
import { listProducts } from '../../lib/api/products'
import {
  listQuoteItemTotalsByQuote,
  listQuotes,
  quoteNumber,
  type Quote,
} from '../../lib/api/quotes'
import { money } from '../../lib/format'
import { useOrg } from '../../lib/org/OrgProvider'
import { ordersTotalForMonth, statusCounts } from '../../lib/quotes/summary'
import { quoteTotal } from '../../lib/quotes/totals'

const STATUS_LABEL: Record<string, string> = {
  draft: 'Rascunho',
  sent: 'Enviado',
  accepted: 'Aceito',
  rejected: 'Rejeitado',
  expired: 'Expirado',
}

const STATUS_CLASS: Record<string, string> = {
  draft: 'bg-ice text-muted',
  sent: 'bg-warn/15 text-warn',
  accepted: 'bg-mint/20 text-mint-dark',
  rejected: 'bg-bad/10 text-bad',
  expired: 'bg-bad/10 text-bad',
}

export default function DashboardPage() {
  const { activeMembership } = useOrg()
  const org = activeMembership?.organization
  const navigate = useNavigate()

  const productsQuery = useQuery({
    queryKey: ['products', org?.id],
    queryFn: () => listProducts(org!.id),
    enabled: !!org,
  })
  const customersQuery = useQuery({
    queryKey: ['customers', org?.id],
    queryFn: () => listCustomers(org!.id),
    enabled: !!org,
  })
  const quotesQuery = useQuery({
    queryKey: ['quotes', org?.id],
    queryFn: () => listQuotes(org!.id),
    enabled: !!org,
  })
  const quotes = quotesQuery.data
  const quoteIds = quotes?.map((q) => q.id) ?? []
  const itemTotalsQuery = useQuery({
    queryKey: ['quote-item-totals', org?.id, quoteIds],
    queryFn: () => listQuoteItemTotalsByQuote(quoteIds),
    enabled: !!org && quoteIds.length > 0,
  })

  if (!org) return null

  const isLoading = productsQuery.isLoading || customersQuery.isLoading || quotesQuery.isLoading
  const isError = productsQuery.isError || customersQuery.isError || quotesQuery.isError

  function retryAll() {
    void productsQuery.refetch()
    void customersQuery.refetch()
    void quotesQuery.refetch()
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <p className="text-sm text-muted">Carregando…</p>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <ErrorState onRetry={retryAll} />
      </div>
    )
  }

  const defaultModelRate = org.default_model_rate
  const itemTotalsByQuote = itemTotalsQuery.data ?? {}
  const statuses = statusCounts(quotes ?? [])
  const ordersTotal = ordersTotalForMonth(quotes ?? [], itemTotalsByQuote, defaultModelRate)
  const recentQuotes = (quotes ?? []).slice(0, 8)
  const hasNothingYet =
    (productsQuery.data?.length ?? 0) === 0 &&
    (customersQuery.data?.length ?? 0) === 0 &&
    (quotes?.length ?? 0) === 0

  function totalFor(quote: Quote): number {
    return quoteTotal(
      itemTotalsByQuote[quote.id] ?? [],
      {
        on: quote.modeling_on,
        mode: quote.modeling_mode === 'fixed' ? 'fixed' : 'hours',
        hours: quote.modeling_hours,
        rate: quote.modeling_rate,
        fixed: quote.modeling_fixed,
      },
      defaultModelRate,
    )
  }

  if (hasNothingYet) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <h1 className="mb-6 font-display text-2xl font-bold text-ink">Painel</h1>
        <EmptyState
          title={`Bem-vindo(a) à ${org.name}. Comece cadastrando um produto ou criando o primeiro orçamento.`}
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Button onClick={() => void navigate('/products/new')}>+ Novo produto</Button>
              <Button variant="ghost" onClick={() => void navigate('/quotes/new')}>
                + Novo orçamento
              </Button>
            </div>
          }
        />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">Painel</h1>
          <p className="text-sm text-muted">Visão geral da {org.name}.</p>
        </div>
        <Button onClick={() => void navigate('/quotes/new')}>+ Novo orçamento</Button>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KpiCard label="Produtos" value={String(productsQuery.data?.length ?? 0)} />
        <KpiCard label="Clientes" value={String(customersQuery.data?.length ?? 0)} />
        <KpiCard label="Orçamentos/pedidos" value={String(quotes?.length ?? 0)} />
        <KpiCard label="Pedidos faturados este mês" value={money(ordersTotal)} />
      </div>

      {Object.keys(statuses).length > 0 ? (
        <div className="mb-6 flex flex-wrap gap-2">
          {Object.entries(statuses).map(([status, count]) => (
            <span
              key={status}
              className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_CLASS[status] ?? 'bg-ice text-muted'}`}
            >
              {count} {STATUS_LABEL[status] ?? status}
            </span>
          ))}
        </div>
      ) : null}

      <section>
        <h2 className="mb-3 text-sm font-semibold text-ink">Orçamentos recentes</h2>
        {recentQuotes.length === 0 ? (
          <EmptyState
            title="Nenhum orçamento ainda — crie o primeiro."
            action={<Button onClick={() => void navigate('/quotes/new')}>+ Novo orçamento</Button>}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th scope="col" className="px-4 py-3">
                    Número
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Cliente
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Tipo
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Total
                  </th>
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">Abrir</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {recentQuotes.map((quote) => (
                  <tr key={quote.id} className="border-b border-line/60 last:border-0">
                    <td className="px-4 py-3 font-medium text-ink">{quoteNumber(quote)}</td>
                    <td className="px-4 py-3">{quote.client_name_snapshot}</td>
                    <td className="px-4 py-3 text-muted">
                      {quote.doc_type === 'order' ? 'Pedido' : 'Orçamento'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-medium ${STATUS_CLASS[quote.status] ?? 'bg-ice text-muted'}`}
                      >
                        {STATUS_LABEL[quote.status] ?? quote.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-ink">
                      {money(totalFor(quote))}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        className="rounded text-sm font-medium text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
                        onClick={() => void navigate(`/quotes/${quote.id}`)}
                      >
                        Abrir<span className="sr-only"> orçamento {quoteNumber(quote)}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-card p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 font-display text-xl font-bold text-ink">{value}</p>
    </div>
  )
}
