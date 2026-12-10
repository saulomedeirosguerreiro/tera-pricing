import { Icon } from '../../components/icons'
import { Avatar } from '../../components/ui/Avatar'
import { publicAssetUrl } from '../../lib/api/organizations'
import type { Customer } from '../../lib/api/customers'
import { countLabel } from './customerStats'

type CustomerListProps = {
  customers: Customer[]
  counts: Map<string, number>
  selectedId: string | null
  query: string
  onQueryChange: (query: string) => void
  onSelect: (id: string) => void
}

export function CustomerList({
  customers,
  counts,
  selectedId,
  query,
  onQueryChange,
  onSelect,
}: CustomerListProps) {
  return (
    <section
      aria-label="Lista de clientes"
      className="overflow-hidden lg:rounded-[14px] lg:border lg:border-line-soft lg:bg-white"
    >
      <div className="sticky top-0 z-10 bg-ice py-2 lg:static lg:border-b lg:border-line-soft lg:bg-white lg:p-3">
        <label className="flex h-11 items-center gap-2 rounded-xl border border-line-soft bg-white px-3 text-muted focus-within:border-mint-dark focus-within:ring-[3px] focus-within:ring-mint/30 lg:h-[38px] lg:rounded-[9px]">
          <Icon name="search" size={18} />
          <input
            type="search"
            name="q"
            aria-label="Buscar cliente"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            placeholder="Nome ou contato…"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none sm:text-sm"
          />
        </label>
      </div>

      {customers.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted">
          Nenhum cliente encontrado para “{query}”.
        </p>
      ) : (
        <ul className="mt-2 overflow-hidden rounded-2xl border border-line-soft bg-white lg:mt-0 lg:rounded-none lg:border-0">
          {customers.map((customer) => {
            const active = customer.id === selectedId
            return (
              <li key={customer.id} className="border-t border-divider first:border-t-0">
                <button
                  type="button"
                  onClick={() => onSelect(customer.id)}
                  aria-current={active ? 'true' : undefined}
                  className={`flex min-h-[72px] w-full items-center gap-3 px-4 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-mint-dark lg:min-h-16 lg:py-2.5 ${active ? 'bg-mint-tint shadow-[inset_3px_0_0_#12a57c]' : 'bg-white hover:bg-subtle'}`}
                >
                  <Avatar
                    name={customer.name}
                    src={customer.image_path ? publicAssetUrl(customer.image_path) : null}
                    fit="contain"
                    size={44}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-ink lg:text-sm">
                      {customer.name}
                    </span>
                    <span className="block truncate text-[13px] text-muted lg:text-xs">
                      {customer.contact ? `${customer.contact} · ` : ''}
                      {countLabel(counts.get(customer.id) ?? 0)}
                    </span>
                  </span>
                  <Icon name="chevronRight" size={16} className="shrink-0 text-[#9aa3b5]" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
