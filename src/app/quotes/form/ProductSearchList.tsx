import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Icon } from '../../../components/icons'
import { inputClass } from '../../../components/TextField'
import type { Product } from '../../../lib/api/products'
import { publicAssetUrl } from '../../../lib/api/organizations'
import { normalizeSearch } from '../../../lib/text'

type Option =
  { kind: 'product'; product: Product; recent: boolean } | { kind: 'create'; name: string }

type ProductSearchListProps = {
  products: Product[]
  recentIds: string[]
  query: string
  onQuery: (value: string) => void
  onPick: (product: Product) => void
  onCreate: (name: string) => void
}

/** Busca de produtos (combobox): digite, use ↑/↓ e Enter, ou crie um produto novo com o texto. */
export function ProductSearchList({
  products,
  recentIds,
  query,
  onQuery,
  onPick,
  onCreate,
}: ProductSearchListProps) {
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [active, setActive] = useState(0)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const options = useMemo<Option[]>(() => {
    const term = normalizeSearch(query.trim())
    if (term) {
      const matches = products
        .filter((p) => normalizeSearch(p.name).includes(term))
        .sort((a, b) => {
          const aStarts = normalizeSearch(a.name).startsWith(term) ? 0 : 1
          const bStarts = normalizeSearch(b.name).startsWith(term) ? 0 : 1
          return aStarts - bStarts || a.name.localeCompare(b.name, 'pt-BR')
        })
        .map((product): Option => ({ kind: 'product', product, recent: false }))
      return [...matches, { kind: 'create', name: query.trim() }]
    }
    const byId = new Map(products.map((p) => [p.id, p]))
    const recent = recentIds
      .map((id) => byId.get(id))
      .filter((p): p is Product => !!p)
      .map((product): Option => ({ kind: 'product', product, recent: true }))
    const recentSet = new Set(recentIds)
    const rest = products
      .filter((p) => !recentSet.has(p.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
      .map((product): Option => ({ kind: 'product', product, recent: false }))
    return [...recent, ...rest, { kind: 'create', name: '' }]
  }, [products, recentIds, query])

  const safeActive = Math.min(active, options.length - 1)
  const optionId = (i: number) => `${listId}-opt-${i}`

  function choose(option: Option) {
    if (option.kind === 'product') onPick(option.product)
    else onCreate(option.name)
  }

  useEffect(() => {
    document.getElementById(optionId(safeActive))?.scrollIntoView?.({ block: 'nearest' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeActive])

  const firstRestIndex = options.findIndex((o) => o.kind === 'product' && !o.recent)
  const hasRecent = !query.trim() && options.some((o) => o.kind === 'product' && o.recent)
  const matchCount = options.filter((o) => o.kind === 'product').length

  return (
    <div className="flex flex-col gap-3">
      <label className="relative block">
        <span className="sr-only">Buscar produto</span>
        <Icon
          name="search"
          size={18}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
        />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={optionId(safeActive)}
          aria-autocomplete="list"
          autoComplete="off"
          enterKeyHint="go"
          placeholder="Buscar produto pelo nome…"
          className={`${inputClass} !h-12 pl-10 text-base sm:!h-11 sm:text-sm`}
          value={query}
          onChange={(e) => {
            onQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((i) => Math.min(i + 1, options.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((i) => Math.max(i - 1, 0))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              const option = options[safeActive]
              if (option) choose(option)
            }
          }}
        />
      </label>

      <p className="sr-only" aria-live="polite">
        {query.trim()
          ? `${matchCount} ${matchCount === 1 ? 'produto encontrado' : 'produtos encontrados'}`
          : ''}
      </p>

      <ul id={listId} role="listbox" aria-label="Produtos" className="flex flex-col gap-0.5">
        {options.map((option, i) => {
          const isActive = i === safeActive
          const base = `flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${isActive ? 'bg-mint-tint ring-1 ring-mint-dark/40' : 'hover:bg-subtle'}`
          const heading =
            hasRecent && i === 0 ? (
              <SectionLabel>Usados recentemente</SectionLabel>
            ) : hasRecent && i === firstRestIndex ? (
              <SectionLabel>Todos os produtos</SectionLabel>
            ) : null
          if (option.kind === 'create') {
            return (
              <li key="create" role="none" className="mt-1 border-t border-divider pt-1.5">
                <div
                  id={optionId(i)}
                  role="option"
                  aria-selected={isActive}
                  className={`${base} text-link`}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(option)}
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-dashed border-mint-dark bg-white">
                    <Icon name="plus" size={18} strokeWidth={2.2} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-[15px] font-semibold sm:text-sm">
                      {option.name ? `Criar produto “${option.name}”` : 'Criar produto novo'}
                    </strong>
                    <span className="block text-xs text-muted">
                      Cadastro rápido sem sair do orçamento
                    </span>
                  </span>
                </div>
              </li>
            )
          }
          const { product } = option
          return (
            <li key={product.id} role="none">
              {heading}
              <div
                id={optionId(i)}
                role="option"
                aria-selected={isActive}
                className={base}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(option)}
              >
                <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-ice text-muted">
                  {product.image_path ? (
                    <img
                      src={publicAssetUrl(product.image_path)}
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : (
                    <Icon name="box" size={18} />
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-ink sm:text-sm">
                  {product.name}
                </span>
                <Icon name="chevronRight" size={16} className="shrink-0 text-muted" />
              </div>
            </li>
          )
        })}
      </ul>
      {query.trim() && matchCount === 0 ? (
        <p className="px-1 text-[13px] text-muted">
          Nenhum produto com “{query.trim()}”. Crie agora — leva menos de um minuto.
        </p>
      ) : null}
      <p className="hidden pt-1 text-center text-xs text-muted lg:block">
        <kbd className="font-sans font-semibold">↑</kbd>{' '}
        <kbd className="font-sans font-semibold">↓</kbd> para navegar ·{' '}
        <kbd className="font-sans font-semibold">Enter</kbd> para escolher
      </p>
    </div>
  )
}

function SectionLabel({ children }: { children: string }) {
  return (
    <p
      role="presentation"
      className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-muted uppercase"
    >
      {children}
    </p>
  )
}
