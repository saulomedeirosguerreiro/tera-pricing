import { Link } from 'react-router'
import { Card } from '../../components/ui/Card'
import { percent } from '../../lib/format'
import type { TopProduct } from '../../lib/dashboard/metrics'

export function TopProducts({
  items,
  showMargin,
  loading,
}: {
  items: TopProduct[]
  showMargin: boolean
  loading: boolean
}) {
  return (
    <Card aria-labelledby="top-titulo" className="p-5">
      <div className="mb-3.5 flex items-baseline justify-between">
        <h2 id="top-titulo" className="text-[15px] font-semibold text-ink">
          Produtos mais orçados
        </h2>
        <Link
          to="/products"
          className="text-[13px] font-semibold text-link hover:text-link-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
        >
          Catálogo
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="py-4 text-sm text-muted">
          {loading ? 'Carregando…' : 'Nenhum item orçado no período.'}
        </p>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item.key} className="py-2.5">
              <div className="mb-1.5 flex justify-between gap-3 text-[13px]">
                <span className="min-w-0 truncate font-medium text-ink">{item.name}</span>
                <span className="shrink-0 text-muted">
                  {item.units.toLocaleString('pt-BR')} un
                  {showMargin ? (
                    <>
                      {' '}
                      · margem <strong className="text-ink">{percent(item.margin)}</strong>
                    </>
                  ) : null}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-divider" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-mint-dark"
                  style={{ width: `${Math.round(item.share * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
