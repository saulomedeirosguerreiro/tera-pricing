import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../../components/EmptyState'
import { Icon } from '../../components/icons'
import { PageBody, PageHeader } from '../../components/ui/PageHeader'
import { deleteProduct, duplicateProduct } from '../../lib/api/products'
import { friendlyError } from '../../lib/errors'
import {
  buildProductsCsv,
  filterCounts,
  filterRows,
  paginate,
  type ProductFilter,
} from '../../lib/products/list'
import { useOrg } from '../../lib/org/OrgProvider'
import { normalizeSearch } from '../../lib/text'
import { ProductsTable } from './ProductsTable'
import { useProductRows, type ProductRow } from './productsData'
import { useConfirm } from '../../components/ui/ConfirmDialog'

const FILTER_LABELS: Record<ProductFilter, string> = {
  all: 'Todos',
  lowMargin: 'Margem baixa',
  multicolor: 'Multicolor',
  noImage: 'Sem imagem',
}

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark'

function downloadCsv(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export default function ProductsPage() {
  const { activeMembership } = useOrg()
  if (!activeMembership) return null
  return <ProductsList org={activeMembership.organization} role={activeMembership.role} />
}

function ProductsList({
  org,
  role,
}: {
  org: NonNullable<ReturnType<typeof useOrg>['activeMembership']>['organization']
  role: NonNullable<ReturnType<typeof useOrg>['activeMembership']>['role']
}) {
  const queryClient = useQueryClient()
  const { rows, seesCosts, isLoading, isError, pricingLoading, refetch } = useProductRows(org, role)
  const [filter, setFilter] = useState<ProductFilter>('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  async function runAction(row: ProductRow, action: () => Promise<unknown>, failure: string) {
    setBusyId(row.id)
    setActionError(null)
    try {
      await action()
      await queryClient.invalidateQueries({ queryKey: ['products', org.id] })
    } catch (err) {
      setActionError(friendlyError(err, failure))
    } finally {
      setBusyId(null)
    }
  }

  function handleDuplicate(row: ProductRow) {
    void runAction(row, () => duplicateProduct(row.id), 'Não foi possível duplicar o produto.')
  }

  const confirm = useConfirm()
  async function handleDelete(row: ProductRow) {
    const ok = await confirm({
      title: `Excluir "${row.name}"?`,
      confirmLabel: 'Excluir produto',
      danger: true,
    })
    if (!ok) return
    void runAction(row, () => deleteProduct(row.product), 'Não foi possível excluir o produto.')
  }

  function handleExport() {
    if (!rows) return
    const csv = buildProductsCsv(rows.map((row) => ({ name: row.name, price: row.price })))
    downloadCsv('produtos.csv', csv)
  }

  const allRows = rows ?? []
  const counts = filterCounts(allRows)
  const filtered = filterRows(allRows, filter, normalizeSearch(query.trim()), normalizeSearch)
  const current = paginate(filtered, page)
  const filters = (Object.keys(FILTER_LABELS) as ProductFilter[]).filter(
    (key) => key !== 'lowMargin' || seesCosts,
  )
  const exportDisabled = !rows?.length || pricingLoading

  return (
    <PageBody>
      <PageHeader
        title="Produtos"
        subtitle={
          rows
            ? `${rows.length} ${rows.length === 1 ? 'produto cadastrado' : 'produtos cadastrados'} · preços calculados pelo modelo de operação de cada um`
            : undefined
        }
        actions={
          <>
            <Button
              variant="secondary"
              className="hidden lg:inline-flex"
              disabled={exportDisabled}
              onClick={handleExport}
            >
              <Icon name="download" size={16} />
              Exportar produtos
            </Button>
            <Link
              to="/products/new"
              className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-ink px-3 text-sm font-semibold text-white transition-colors hover:bg-ink-2 lg:h-10 lg:rounded-[10px] lg:px-4 ${FOCUS}`}
            >
              <Icon name="plus" size={18} strokeWidth={2.2} />
              <span className="sr-only lg:not-sr-only">Novo produto</span>
            </Link>
          </>
        }
      />

      {actionError ? (
        <p
          role="alert"
          className="mb-4 rounded-xl border border-[#f3c7c7] bg-[#fdf3f3] p-3 text-sm text-danger"
        >
          {actionError}
        </p>
      ) : null}

      {isLoading ? (
        <LoadingBlock />
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : allRows.length === 0 ? (
        <EmptyState
          title="Nenhum produto ainda."
          description="Cadastre o primeiro produto para ver preço sugerido e margem."
          action={
            <Link
              to="/products/new"
              className={`inline-flex h-10 items-center gap-2 rounded-[10px] bg-ink px-4 text-sm font-semibold text-white hover:bg-ink-2 ${FOCUS}`}
            >
              <Icon name="plus" size={16} strokeWidth={2.2} />
              Novo produto
            </Link>
          }
        />
      ) : (
        <div className="lg:overflow-hidden lg:rounded-[14px] lg:border lg:border-line-soft lg:bg-white">
          <div className="sticky top-0 z-10 flex flex-col gap-2 bg-ice py-2 lg:static lg:flex-row lg:flex-wrap lg:items-center lg:gap-2.5 lg:border-b lg:border-line-soft lg:bg-white lg:px-4 lg:py-3.5">
            <label className="flex h-12 items-center gap-2 rounded-xl border border-line bg-white px-4 text-muted focus-within:border-mint-dark focus-within:ring-[3px] focus-within:ring-mint/30 lg:h-[38px] lg:max-w-[340px] lg:flex-1 lg:basis-64 lg:rounded-[9px] lg:border-line-soft lg:px-3">
              <Icon name="search" size={16} />
              <input
                type="search"
                name="q"
                aria-label="Buscar produtos pelo nome"
                placeholder="Buscar produto…"
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setPage(1)
                }}
                className="min-w-0 flex-1 border-0 bg-transparent text-base text-ink outline-none sm:text-[13px]"
              />
            </label>
            <div
              role="group"
              aria-label="Filtros"
              className="no-scrollbar -mr-4 flex gap-2 overflow-x-auto pr-4 sm:-mr-8 sm:pr-8 lg:mr-0 lg:overflow-visible lg:pr-0"
            >
              {filters.map((key) => {
                const active = key === filter
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setFilter(key)
                      setPage(1)
                    }}
                    className={`h-11 shrink-0 rounded-full border px-4 text-[15px] transition-colors lg:h-[38px] lg:rounded-[9px] lg:px-3 lg:text-[13px] ${FOCUS} ${active ? 'border-ink bg-ink font-semibold text-white' : 'border-line bg-white font-medium text-ink-2 hover:border-dash lg:border-line-soft'}`}
                  >
                    {FILTER_LABELS[key]} <span className="opacity-70">{counts[key]}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="py-6 lg:p-6">
              <EmptyState
                title="Nenhum produto encontrado."
                description="Ajuste a busca ou troque o filtro."
              />
            </div>
          ) : (
            <div className="pt-2 lg:pt-0">
              <ProductsTable
                rows={current.items}
                seesCosts={seesCosts}
                busyId={busyId}
                onDuplicate={handleDuplicate}
                onDelete={(row) => void handleDelete(row)}
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13px] text-muted lg:border-t lg:border-line-soft lg:px-4">
            <span aria-live="polite">
              Mostrando {current.from}–{current.to} de {current.total}
            </span>
            <div className="flex gap-3">
              <Button
                variant="secondary"
                size="sm"
                disabled={current.page <= 1}
                onClick={() => setPage(current.page - 1)}
              >
                Anterior
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={current.page >= current.pageCount}
                onClick={() => setPage(current.page + 1)}
              >
                Próxima
              </Button>
            </div>
          </div>
        </div>
      )}
    </PageBody>
  )
}
