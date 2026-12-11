import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../../components/EmptyState'
import { Icon } from '../../components/icons'
import { PageBody, PageHeader } from '../../components/ui/PageHeader'
import { deleteCustomer, listCustomers, type Customer } from '../../lib/api/customers'
import { listQuoteItemTotalsByQuote, listQuotes, type Quote } from '../../lib/api/quotes'
import { useOrg } from '../../lib/org/OrgProvider'
import { normalizeSearch } from '../../lib/text'
import { CustomerDetail } from './CustomerDetail'
import { CustomerList } from './CustomerList'
import { CustomerSheet } from './CustomerSheet'
import { acceptedTotal, quotesByCustomer, totalOfQuote } from './customerStats'
import { useIsDesktop } from './useIsDesktop'
import { useConfirm } from '../../components/ui/ConfirmDialog'

const NEW_ID = 'new'
const NO_QUOTES: Quote[] = []

export default function CustomersPage() {
  const { activeMembership } = useOrg()
  const org = activeMembership?.organization
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const isDesktop = useIsDesktop()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const selectedParam = params.get('id')

  const customersQuery = useQuery({
    queryKey: ['customers', org?.id],
    queryFn: () => listCustomers(org!.id),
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

  const customers = customersQuery.data
  const grouped = useMemo(() => quotesByCustomer(quotesQuery.data ?? []), [quotesQuery.data])
  const counts = useMemo(
    () => new Map([...grouped].map(([id, list]) => [id, list.length])),
    [grouped],
  )
  const filtered = useMemo(() => {
    const needle = normalizeSearch(query.trim())
    if (!needle || !customers) return customers ?? []
    return customers.filter((c) => normalizeSearch(`${c.name} ${c.contact ?? ''}`).includes(needle))
  }, [customers, query])

  if (!org) return null
  const orgId = org.id
  const defaultRate = org.default_model_rate

  const isNew = selectedParam === NEW_ID
  const fromParam = customers?.find((c) => c.id === selectedParam) ?? null
  const selected: Customer | null = isNew
    ? null
    : (fromParam ?? (isDesktop ? (filtered[0] ?? null) : null))
  const panelOpen = isNew || selected !== null
  const selectedQuotes = selected ? (grouped.get(selected.id) ?? NO_QUOTES) : NO_QUOTES
  const itemTotals = totalsQuery.data ?? {}

  function select(id: string | null) {
    setParams(id ? { id } : {}, { replace: true })
  }

  async function invalidate() {
    await queryClient.invalidateQueries({ queryKey: ['customers', orgId] })
  }

  async function handleCreated(created: Customer) {
    await invalidate()
    select(created.id)
  }

  async function handleDelete(customer: Customer) {
    const ok = await confirm({
      title: `Excluir "${customer.name}"?`,
      body: 'Orçamentos já feitos continuam intactos.',
      confirmLabel: 'Excluir cliente',
      danger: true,
    })
    if (!ok) return
    await deleteCustomer(customer)
    select(null)
    await Promise.all([
      invalidate(),
      queryClient.invalidateQueries({ queryKey: ['quotes', orgId] }),
    ])
  }

  const detailProps = {
    orgId,
    customer: selected ?? undefined,
    quotes: selectedQuotes,
    totalOf: (quote: Quote) => totalOfQuote(quote, itemTotals, defaultRate),
    acceptedSum: acceptedTotal(selectedQuotes, itemTotals, defaultRate),
    onCreated: handleCreated,
    onChanged: invalidate,
    onDelete: (customer: Customer) => void handleDelete(customer),
    onClose: () => select(null),
  }

  const newButton = (
    <Button
      onClick={() => select(NEW_ID)}
      aria-label="Novo cliente"
      className="max-lg:w-11 max-lg:px-0"
    >
      <Icon name="plus" size={16} strokeWidth={2.2} />
      <span className="max-lg:sr-only">Novo cliente</span>
    </Button>
  )

  let content
  if (customersQuery.isLoading) {
    content = <LoadingBlock />
  } else if (customersQuery.isError) {
    content = <ErrorState onRetry={() => void customersQuery.refetch()} />
  } else if (customers && customers.length === 0 && !isNew) {
    content = (
      <EmptyState
        icon="users"
        title="Nenhum cliente cadastrado ainda."
        description="Cadastre quem você orça para reaproveitar os dados em cada orçamento."
        action={<Button onClick={() => select(NEW_ID)}>Novo cliente</Button>}
      />
    )
  } else {
    content = (
      <div className="grid items-start gap-4 lg:grid-cols-[290px_minmax(0,1fr)] xl:grid-cols-[minmax(340px,400px)_minmax(0,1fr)]">
        <CustomerList
          customers={filtered}
          counts={counts}
          selectedId={isNew ? null : (selected?.id ?? null)}
          query={query}
          onQueryChange={setQuery}
          onSelect={select}
        />
        {isDesktop && panelOpen ? <CustomerDetail {...detailProps} /> : null}
      </div>
    )
  }

  return (
    <PageBody>
      <PageHeader
        title="Clientes"
        subtitle="Empresas e revendedores para quem você orça"
        actions={newButton}
      />
      {content}
      {!isDesktop && panelOpen ? (
        <CustomerSheet key={selected?.id ?? NEW_ID} {...detailProps} />
      ) : null}
    </PageBody>
  )
}
