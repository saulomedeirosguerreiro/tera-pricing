import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { listCustomers } from '../../lib/api/customers'
import { listProducts } from '../../lib/api/products'
import { listQuotes, quoteNumber } from '../../lib/api/quotes'
import { useOrg } from '../../lib/org/OrgProvider'
import { docTypeLabel } from '../../lib/quotes/status'
import { normalizeSearch } from '../../lib/text'
import { Icon, type IconName } from '../icons'
import { Sheet } from '../ui/Sheet'
import { track } from '../../lib/analytics/ga'

type Result = { id: string; label: string; meta: string; to: string; icon: IconName }

/** Busca global (Ctrl K) sobre produtos, clientes e orçamentos já carregados pelo React Query. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { activeMembership } = useOrg()
  const orgId = activeMembership?.organizationId
  const navigate = useNavigate()
  const [term, setTerm] = useState('')

  const products = useQuery({
    queryKey: ['products', orgId],
    queryFn: () => listProducts(orgId!),
    enabled: open && !!orgId,
  })
  const customers = useQuery({
    queryKey: ['customers', orgId],
    queryFn: () => listCustomers(orgId!),
    enabled: open && !!orgId,
  })
  const quotes = useQuery({
    queryKey: ['quotes', orgId],
    queryFn: () => listQuotes(orgId!),
    enabled: open && !!orgId,
  })

  const results = useMemo<Result[]>(() => {
    const q = normalizeSearch(term.trim())
    const all: Result[] = [
      ...(quotes.data ?? []).map((quote) => ({
        id: `q-${quote.id}`,
        label: `${docTypeLabel(quote.doc_type)} ${quoteNumber(quote)}`,
        meta: quote.client_name_snapshot ?? 'Sem cliente',
        to: `/quotes/${quote.id}`,
        icon: 'file' as const,
      })),
      ...(products.data ?? []).map((product) => ({
        id: `p-${product.id}`,
        label: product.name,
        meta: 'Produto',
        to: `/products/${product.id}`,
        icon: 'box' as const,
      })),
      ...(customers.data ?? []).map((customer) => ({
        id: `c-${customer.id}`,
        label: customer.name,
        meta: customer.contact ?? 'Cliente',
        to: `/customers?id=${customer.id}`,
        icon: 'users' as const,
      })),
    ]
    if (!q) return all.slice(0, 8)
    return all.filter((r) => normalizeSearch(`${r.label} ${r.meta}`).includes(q)).slice(0, 20)
  }, [term, quotes.data, products.data, customers.data])

  function go(to: string) {
    // O termo digitado não vai para o GA: só quantos resultados havia.
    track('search', { results_count: results.length })
    onClose()
    setTerm('')
    void navigate(to)
  }

  return (
    <Sheet open={open} onClose={onClose} title="Buscar" placement="center">
      <label className="flex h-12 items-center gap-2 rounded-xl border border-line px-3 focus-within:border-mint-dark focus-within:ring-[3px] focus-within:ring-mint/35">
        <Icon name="search" size={18} className="text-muted" />
        <span className="sr-only">Buscar produtos, clientes, orçamentos</span>
        <input
          autoFocus
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) go(results[0].to)
          }}
          placeholder="Buscar produtos, clientes, orçamentos…"
          className="h-full flex-1 bg-transparent text-base outline-none sm:text-sm"
        />
      </label>
      <ul className="mt-3 flex flex-col" aria-label="Resultados">
        {results.length === 0 ? (
          <li className="py-6 text-center text-sm text-muted">Nada encontrado para “{term}”.</li>
        ) : (
          results.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => go(r.to)}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-2 focus-visible:outline-mint-dark"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-divider text-ink-2">
                  <Icon name={r.icon} size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{r.label}</span>
                  <span className="block truncate text-xs text-muted">{r.meta}</span>
                </span>
                <Icon name="chevronRight" size={16} className="text-[#7b869b]" />
              </button>
            </li>
          ))
        )}
      </ul>
    </Sheet>
  )
}
