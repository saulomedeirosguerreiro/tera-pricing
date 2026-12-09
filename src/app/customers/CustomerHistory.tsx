import { Link } from 'react-router'
import { StatusBadge } from '../../components/ui/Badge'
import { money } from '../../lib/format'
import { quoteNumber, type Quote } from '../../lib/api/quotes'
import { docTypeLabel } from '../../lib/quotes/status'

type CustomerHistoryProps = {
  quotes: Quote[]
  totalOf: (quote: Quote) => number
  emptyText?: string
}

export function CustomerHistory({
  quotes,
  totalOf,
  emptyText = 'Nenhum orçamento para este cliente ainda.',
}: CustomerHistoryProps) {
  if (quotes.length === 0) {
    return <p className="py-3 text-sm text-muted">{emptyText}</p>
  }
  return (
    <ul>
      {quotes.map((quote) => (
        <li key={quote.id} className="border-t border-divider first:border-t-0">
          <Link
            to={`/quotes/${quote.id}`}
            className="flex flex-wrap items-center -mx-2 gap-x-3 gap-y-1 rounded-lg px-2 py-3 text-sm text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-mint-dark"
          >
            <span className="w-20 shrink-0 font-mono text-xs text-muted">{quoteNumber(quote)}</span>
            <span className="min-w-0 flex-1">{docTypeLabel(quote.doc_type)}</span>
            <StatusBadge status={quote.status} />
            <span className="w-28 text-right font-semibold">{money(totalOf(quote))}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
