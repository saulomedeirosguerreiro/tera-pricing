import { Link } from 'react-router'
import { Icon } from '../../components/icons'
import { Badge, MarginBadge } from '../../components/ui/Badge'
import { minutesLabel, money } from '../../lib/format'
import { ColorDots, ProductThumb } from './ProductParts'
import type { ProductRow } from './productsData'

type Props = {
  rows: ProductRow[]
  seesCosts: boolean
  busyId: string | null
  onDuplicate: (row: ProductRow) => void
  onDelete: (row: ProductRow) => void
}

const ICON_BUTTON =
  'flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-divider hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-mint-dark disabled:opacity-50 lg:h-[34px] lg:w-[34px]'

function RowActions({
  row,
  busyId,
  onDuplicate,
  onDelete,
}: Omit<Props, 'rows' | 'seesCosts'> & { row: ProductRow }) {
  const busy = busyId === row.id
  return (
    <div className="flex items-center justify-end">
      <button
        type="button"
        className={ICON_BUTTON}
        disabled={busy}
        onClick={() => onDuplicate(row)}
      >
        <Icon name="copy" size={16} />
        <span className="sr-only">Duplicar {row.name}</span>
      </button>
      <button type="button" className={ICON_BUTTON} disabled={busy} onClick={() => onDelete(row)}>
        <Icon name="trash" size={16} />
        <span className="sr-only">Excluir {row.name}</span>
      </button>
    </div>
  )
}

const TH = 'px-3 py-[11px] font-semibold'

/** Tabela no desktop (≥ lg) e lista de cartões no mobile. */
export function ProductsTable(props: Props) {
  const { rows, seesCosts } = props
  return (
    <>
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead>
            <tr className="bg-subtle text-left text-xs text-muted">
              <th scope="col" className={`${TH} px-4`}>
                Produto
              </th>
              <th scope="col" className={TH}>
                Filamentos
              </th>
              <th scope="col" className={`${TH} text-right`}>
                Tempo / peça
              </th>
              {seesCosts ? (
                <th scope="col" className={`${TH} text-right`}>
                  Custo un.
                </th>
              ) : null}
              <th scope="col" className={`${TH} text-right`}>
                Preço sugerido
              </th>
              {seesCosts ? (
                <th scope="col" className={`${TH} text-right`}>
                  Margem
                </th>
              ) : null}
              <th scope="col" className={TH}>
                Modelo
              </th>
              <th scope="col" className={`${TH} px-4 text-right`}>
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-divider hover:bg-subtle">
                <td className="px-4 py-3">
                  <Link
                    to={`/products/${row.id}`}
                    className="flex items-center gap-3 rounded-lg text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
                  >
                    <ProductThumb name={row.name} imagePath={row.imagePath} size={40} />
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {row.name}
                      {row.isAccessory ? <Badge tone="blue">Acessório</Badge> : null}
                    </span>
                  </Link>
                </td>
                <td className="px-3 py-3">
                  {row.isAccessory ? (
                    <span className="text-muted">—</span>
                  ) : (
                    <ColorDots colors={row.colors} />
                  )}
                </td>
                <td className="px-3 py-3 text-right text-ink-2">
                  {row.isAccessory ? '—' : minutesLabel(row.sliceMinutes)}
                </td>
                {seesCosts ? (
                  <td className="px-3 py-3 text-right text-ink-2">{money(row.cost)}</td>
                ) : null}
                <td className="px-3 py-3 text-right font-semibold">{money(row.price)}</td>
                {seesCosts ? (
                  <td className="px-3 py-3 text-right">
                    <MarginBadge margin={row.margin} />
                  </td>
                ) : null}
                <td className="px-3 py-3 text-[13px] text-muted">{row.profileName}</td>
                <td className="px-4 py-3">
                  <RowActions {...props} row={row} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-2 lg:hidden">
        {rows.map((row) => (
          <li key={row.id} className="rounded-2xl border border-line-soft bg-white">
            <Link
              to={`/products/${row.id}`}
              className="flex items-center gap-3 rounded-2xl p-3 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
            >
              <ProductThumb name={row.name} imagePath={row.imagePath} size={64} />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-[15px] leading-tight font-semibold">{row.name}</span>
                <span className="text-[13px] leading-snug text-muted">
                  {row.isAccessory
                    ? 'Acessório / embalagem'
                    : `${minutesLabel(row.sliceMinutes)} · ${row.profileName}`}
                </span>
                <span className="flex items-center justify-between gap-2">
                  <span className="font-display text-[17px] font-bold">{money(row.price)}</span>
                  {seesCosts ? (
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-muted">
                      margem <MarginBadge margin={row.margin} />
                    </span>
                  ) : null}
                </span>
              </span>
              <Icon name="chevronRight" size={16} className="shrink-0 text-[#7b869b]" />
            </Link>
            <div className="border-t border-divider px-2">
              <RowActions {...props} row={row} />
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
