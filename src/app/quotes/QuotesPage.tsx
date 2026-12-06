import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState } from '../../components/EmptyState'
import {
  listQuoteItemTotalsByQuote,
  listQuotes,
  quoteNumber,
  type Quote,
} from '../../lib/api/quotes'
import { money } from '../../lib/format'
import { quoteTotal } from '../../lib/quotes/totals'
import { useOrg } from '../../lib/org/OrgProvider'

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

export default function QuotesPage() {
  const { activeMembership } = useOrg()
  const org = activeMembership?.organization
  const navigate = useNavigate()

  const {
    data: quotes,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['quotes', org?.id],
    queryFn: () => listQuotes(org!.id),
    enabled: !!org,
  })
  const quoteIds = quotes?.map((q) => q.id) ?? []
  const { data: itemTotalsByQuote } = useQuery({
    queryKey: ['quote-item-totals', org?.id, quoteIds],
    queryFn: () => listQuoteItemTotalsByQuote(quoteIds),
    enabled: !!org && quoteIds.length > 0,
  })

  if (!org) return null
  const defaultModelRate = org.default_model_rate

  function totalFor(quote: Quote): number {
    const itemTotals = itemTotalsByQuote?.[quote.id] ?? []
    return quoteTotal(
      itemTotals,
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

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-ink">Orçamento / Pedido</h1>
        <Button onClick={() => void navigate('/quotes/new')}>+ Novo orçamento</Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted">Carregando…</p>
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : quotes && quotes.length === 0 ? (
        <EmptyState
          title="Nenhum orçamento ainda — crie o primeiro."
          action={<Button onClick={() => void navigate('/quotes/new')}>+ Novo orçamento</Button>}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="px-4 py-3">Número</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {quotes?.map((quote) => (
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
    </div>
  )
}
