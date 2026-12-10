import { Link } from 'react-router'
import { Icon } from '../../components/icons'
import { Avatar } from '../../components/ui/Avatar'
import { StatusBadge } from '../../components/ui/Badge'
import { quoteNumber } from '../../lib/api/quotes'
import { whenLabel } from '../../lib/dashboard/metrics'
import { money } from '../../lib/format'
import type { RecentQuote } from './useDashboardData'

/** Cartões-link no mobile; linhas dentro de um card no desktop. */
export function RecentQuotes({ items, now }: { items: RecentQuote[]; now: Date }) {
  return (
    <section
      aria-labelledby="recentes-titulo"
      className="lg:h-full lg:rounded-[14px] lg:border lg:border-line-soft lg:bg-white lg:p-5"
    >
      <div className="mb-2 flex items-center justify-between lg:items-baseline">
        <h2
          id="recentes-titulo"
          className="text-[17px] font-bold text-ink lg:text-[15px] lg:font-semibold"
        >
          Orçamentos recentes
        </h2>
        <Link
          to="/quotes"
          className="flex min-h-11 items-center pl-4 text-[15px] font-semibold text-link hover:text-link-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark lg:min-h-0 lg:text-[13px]"
        >
          Ver todos
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="py-4 text-sm text-muted">Nenhum orçamento ainda.</p>
      ) : (
        <ul className="flex flex-col gap-2 lg:gap-0">
          {items.map(({ quote, total, units, imageUrl }) => (
            <li key={quote.id}>
              <Link
                to={`/quotes/${quote.id}`}
                className="flex min-h-16 items-center gap-3 rounded-2xl border border-line-soft bg-white px-3 py-2 text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark lg:min-h-0 lg:rounded-lg lg:border-0 lg:border-t lg:border-divider lg:bg-transparent lg:px-1.5 lg:py-2.5"
              >
                <Avatar
                  name={quote.client_name_snapshot}
                  src={imageUrl}
                  fit="contain"
                  variant="soft"
                  shape="rounded"
                  size={40}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold lg:text-sm">
                    {quote.client_name_snapshot}
                  </span>
                  <span className="block truncate text-[13px] text-muted lg:text-xs">
                    {quoteNumber(quote)}
                    {units != null ? ` · ${units.toLocaleString('pt-BR')} un` : ''}
                    <span className="hidden lg:inline"> · {whenLabel(quote.created_at, now)}</span>
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className="font-display text-[15px] font-bold tracking-tight lg:font-sans lg:text-sm lg:font-semibold">
                    {money(total)}
                  </span>
                  <StatusBadge status={quote.status} />
                </span>
                <Icon name="chevronRight" size={16} className="shrink-0 text-muted lg:hidden" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
