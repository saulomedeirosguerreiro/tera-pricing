import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../../components/EmptyState'
import { Icon } from '../../components/icons'
import { Avatar } from '../../components/ui/Avatar'
import { PageBody, PageHeader } from '../../components/ui/PageHeader'
import { listMembers } from '../../lib/api/members'
import { publicAssetUrl } from '../../lib/api/organizations'
import { listQuoteItemTotalsByQuote, listQuotes, type Quote } from '../../lib/api/quotes'
import { deleteSeller, listSellers, type Seller } from '../../lib/api/sellers'
import { useOrg } from '../../lib/org/OrgProvider'
import { normalizeSearch } from '../../lib/text'
import { totalOfQuote } from '../customers/customerStats'
import { useIsDesktop } from '../customers/useIsDesktop'
import { SellerDetail, SellerSheet } from './SellerPanels'
import { quotesBySeller, sellerContactLine } from './sellerStats'
import { useConfirm } from '../../components/ui/ConfirmDialog'

const NEW_ID = 'new'
const NO_QUOTES: Quote[] = []

export default function SellersPage() {
  const { activeMembership } = useOrg()
  const org = activeMembership?.organization
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const isDesktop = useIsDesktop()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const selectedParam = params.get('id')

  const sellersQuery = useQuery({
    queryKey: ['sellers', org?.id],
    queryFn: () => listSellers(org!.id),
    enabled: !!org,
  })
  const membersQuery = useQuery({
    queryKey: ['members', org?.id],
    queryFn: () => listMembers(org!.id),
    enabled: !!org,
  })
  const quotesQuery = useQuery({
    queryKey: ['quotes', org?.id],
    queryFn: () => listQuotes(org!.id),
    enabled: !!org,
  })
  const quoteIds = useMemo(() => quotesQuery.data?.map((q) => q.id) ?? [], [quotesQuery.data])
  const totalsQuery = useQuery({
    queryKey: ['quote-item-totals', org?.id, quoteIds],
    queryFn: () => listQuoteItemTotalsByQuote(quoteIds),
    enabled: !!org && quotesQuery.isSuccess,
  })

  const sellers = sellersQuery.data
  const grouped = useMemo(() => quotesBySeller(quotesQuery.data ?? []), [quotesQuery.data])
  const takenUserIds = useMemo(
    () => new Set((sellers ?? []).flatMap((s) => (s.user_id ? [s.user_id] : []))),
    [sellers],
  )
  const filtered = useMemo(() => {
    const needle = normalizeSearch(query.trim())
    if (!needle || !sellers) return sellers ?? []
    return sellers.filter((s) =>
      normalizeSearch(`${s.name} ${s.email ?? ''} ${s.phone ?? ''}`).includes(needle),
    )
  }, [sellers, query])

  if (!org) return null
  const orgId = org.id
  const defaultRate = org.default_model_rate

  const isNew = selectedParam === NEW_ID
  const fromParam = sellers?.find((s) => s.id === selectedParam) ?? null
  const selected: Seller | null = isNew
    ? null
    : (fromParam ?? (isDesktop ? (filtered[0] ?? null) : null))
  const panelOpen = isNew || selected !== null
  const itemTotals = totalsQuery.data ?? {}

  function select(id: string | null) {
    setParams(id ? { id } : {}, { replace: true })
  }

  async function invalidate() {
    await queryClient.invalidateQueries({ queryKey: ['sellers', orgId] })
  }

  async function handleDelete(seller: Seller) {
    const ok = await confirm({
      title: `Excluir "${seller.name}"?`,
      body: 'Orçamentos e pedidos já feitos mantêm o nome do vendedor no histórico.',
      confirmLabel: 'Excluir vendedor',
      danger: true,
    })
    if (!ok) return
    await deleteSeller(seller)
    select(null)
    await Promise.all([
      invalidate(),
      queryClient.invalidateQueries({ queryKey: ['quotes', orgId] }),
    ])
  }

  const panelProps = {
    orgId,
    seller: selected ?? undefined,
    members: membersQuery.data ?? [],
    takenUserIds,
    defaultCommissionRate: org.default_commission_rate,
    quotes: selected ? (grouped.get(selected.id) ?? NO_QUOTES) : NO_QUOTES,
    totalOf: (quote: Quote) => totalOfQuote(quote, itemTotals, defaultRate),
    onCreated: async (created: Seller) => {
      await invalidate()
      select(created.id)
    },
    onChanged: invalidate,
    onDelete: (seller: Seller) => void handleDelete(seller),
    onClose: () => select(null),
  }

  const newButton = (
    <Button
      onClick={() => select(NEW_ID)}
      aria-label="Novo vendedor"
      className="max-lg:w-11 max-lg:px-0"
    >
      <Icon name="plus" size={16} strokeWidth={2.2} />
      <span className="max-lg:sr-only">Novo vendedor</span>
    </Button>
  )

  let content
  if (sellersQuery.isLoading) {
    content = <LoadingBlock />
  } else if (sellersQuery.isError) {
    content = <ErrorState onRetry={() => void sellersQuery.refetch()} />
  } else if (sellers && sellers.length === 0 && !isNew) {
    content = (
      <EmptyState
        icon="badge"
        title="Nenhum vendedor cadastrado ainda."
        description="Cadastre quem fecha as vendas para indicar o responsável em cada orçamento e calcular a comissão."
        action={<Button onClick={() => select(NEW_ID)}>Novo vendedor</Button>}
      />
    )
  } else {
    content = (
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(340px,400px)_minmax(0,1fr)]">
        <section
          aria-label="Lista de vendedores"
          className="overflow-hidden lg:rounded-[14px] lg:border lg:border-line-soft lg:bg-white"
        >
          <div className="sticky top-0 z-10 bg-ice py-2 lg:static lg:border-b lg:border-line-soft lg:bg-white lg:p-3">
            <label className="flex h-11 items-center gap-2 rounded-xl border border-line-soft bg-white px-3 text-muted focus-within:border-mint-dark focus-within:ring-[3px] focus-within:ring-mint/30 lg:h-[38px] lg:rounded-[9px]">
              <Icon name="search" size={18} />
              <input
                type="search"
                aria-label="Buscar vendedor"
                autoComplete="off"
                spellCheck={false}
                placeholder="Nome, e-mail ou telefone…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none sm:text-sm"
              />
            </label>
          </div>
          {filtered.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted">
              Nenhum vendedor encontrado para “{query}”.
            </p>
          ) : (
            <ul className="mt-2 overflow-hidden rounded-2xl border border-line-soft bg-white lg:mt-0 lg:rounded-none lg:border-0">
              {filtered.map((seller) => {
                const active = !isNew && seller.id === selected?.id
                const count = grouped.get(seller.id)?.length ?? 0
                const contact = sellerContactLine(seller)
                return (
                  <li key={seller.id} className="border-t border-divider first:border-t-0">
                    <button
                      type="button"
                      onClick={() => select(seller.id)}
                      aria-current={active ? 'true' : undefined}
                      className={`flex min-h-[72px] w-full items-center gap-3 px-4 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-mint-dark lg:min-h-16 lg:py-2.5 ${active ? 'bg-mint-tint shadow-[inset_3px_0_0_#12a57c]' : 'bg-white hover:bg-subtle'}`}
                    >
                      <Avatar
                        name={seller.name}
                        src={seller.image_path ? publicAssetUrl(seller.image_path) : null}
                        size={44}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold text-ink lg:text-sm">
                          {seller.name}
                        </span>
                        <span className="block truncate text-[13px] text-muted lg:text-xs">
                          {contact ? `${contact} · ` : ''}
                          {count} {count === 1 ? 'documento' : 'documentos'}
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
        {isDesktop && panelOpen ? <SellerDetail {...panelProps} /> : null}
      </div>
    )
  }

  return (
    <PageBody>
      <PageHeader
        title="Vendedores"
        subtitle="Quem fecha as vendas e recebe comissão"
        actions={newButton}
      />
      {content}
      {!isDesktop && panelOpen ? (
        <SellerSheet key={selected?.id ?? NEW_ID} {...panelProps} />
      ) : null}
    </PageBody>
  )
}
