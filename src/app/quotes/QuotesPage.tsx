import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../../components/EmptyState'
import { Icon } from '../../components/icons'
import { Avatar } from '../../components/ui/Avatar'
import { Badge, QuickBadge, StatusBadge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { PageBody, PageHeader } from '../../components/ui/PageHeader'
import { Segmented } from '../../components/ui/Segmented'
import { customerImageUrls, listCustomers } from '../../lib/api/customers'
import {
  listQuoteItemTotalsByQuote,
  listQuotes,
  quoteNumber,
  type Quote,
} from '../../lib/api/quotes'
import { financeKeys } from '../../lib/api/finance'
import { listQuotePaymentStatus } from '../../lib/api/sales'
import {
  PAYMENT_SITUATION_LABEL,
  PAYMENT_SITUATION_TONE,
  type PaymentSituation,
} from '../../lib/finance/entries'
import { money } from '../../lib/format'
import { useOrg } from '../../lib/org/OrgProvider'
import {
  QUOTE_STATUSES,
  QUOTE_STATUS_LABEL,
  docTypeLabel,
  type QuoteStatus,
} from '../../lib/quotes/status'
import { freightAmount, quoteDiscount, quoteTotal } from '../../lib/quotes/totals'
import { normalizeSearch } from '../../lib/text'

type StatusFilter = QuoteStatus | 'all'
type TypeFilter = 'all' | 'quote' | 'order'

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'quote', label: 'Orçamento' },
  { value: 'order', label: 'Pedido' },
]

const dateFormatter = new Intl.DateTimeFormat('pt-BR')
const formatDate = (iso: string) => dateFormatter.format(new Date(iso))

export default function QuotesPage() {
  const { activeMembership } = useOrg()
  const org = activeMembership?.organization
  const navigate = useNavigate()
  const [status, setStatus] = useState<StatusFilter>('all')
  const [docType, setDocType] = useState<TypeFilter>('all')
  const [search, setSearch] = useState('')

  const {
    data: quotes,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['quotes', org?.id],
    queryFn: () => listQuotes(org!.id),
    enabled: !!org,
  })
  const quoteIds = useMemo(() => quotes?.map((q) => q.id) ?? [], [quotes])
  const { data: itemTotalsByQuote } = useQuery({
    queryKey: ['quote-item-totals', org?.id, quoteIds],
    queryFn: () => listQuoteItemTotalsByQuote(quoteIds),
    enabled: !!org && quoteIds.length > 0,
  })

  // Situação do pagamento dos pedidos aceitos (qualquer papel lê; sem valores).
  const { data: paymentByQuote } = useQuery({
    queryKey: financeKeys.paymentStatus(org?.id),
    queryFn: listQuotePaymentStatus,
    enabled: !!org,
  })

  // Foto/logo do cadastro para os avatares; sem ela (ou cliente excluído) ficam as iniciais.
  const { data: customers } = useQuery({
    queryKey: ['customers', org?.id],
    queryFn: () => listCustomers(org!.id),
    enabled: !!org,
  })
  const customerImages = useMemo(() => customerImageUrls(customers), [customers])
  const imageOf = (quote: Quote) =>
    (quote.customer_id && customerImages.get(quote.customer_id)) || null

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: quotes?.length ?? 0 }
    for (const q of quotes ?? []) result[q.status] = (result[q.status] ?? 0) + 1
    return result
  }, [quotes])

  const filtered = useMemo(() => {
    const term = normalizeSearch(search.trim())
    return (quotes ?? []).filter((q) => {
      if (status !== 'all' && q.status !== status) return false
      if (docType !== 'all' && q.doc_type !== docType) return false
      if (!term) return true
      return normalizeSearch(`${quoteNumber(q)} ${q.client_name_snapshot}`).includes(term)
    })
  }, [quotes, status, docType, search])

  if (!org) return null
  const defaultModelRate = org.default_model_rate

  function totalFor(quote: Quote): number {
    return quoteTotal(
      itemTotalsByQuote?.[quote.id] ?? [],
      {
        on: quote.modeling_on,
        mode: quote.modeling_mode === 'fixed' ? 'fixed' : 'hours',
        hours: quote.modeling_hours,
        rate: quote.modeling_rate,
        fixed: quote.modeling_fixed,
      },
      defaultModelRate,
      quoteDiscount(quote),
      freightAmount(quote),
    )
  }

  const newButton = (
    <>
      <Button
        variant="secondary"
        onClick={() => void navigate('/quotes/new?mode=quick')}
        title="Orçamento rápido: itens digitados, sem catálogo"
      >
        <Icon name="zap" size={16} strokeWidth={2.2} className="text-warn" />
        Orçamento rápido
      </Button>
      <Button onClick={() => void navigate('/quotes/new?mode=standard')}>
        <Icon name="plus" size={16} strokeWidth={2.2} />
        Novo orçamento
      </Button>
    </>
  )
  const total = quotes?.length ?? 0

  return (
    <PageBody>
      <PageHeader
        title="Orçamentos"
        subtitle={
          quotes
            ? `${total} ${total === 1 ? 'documento' : 'documentos'} entre orçamentos e pedidos`
            : undefined
        }
        actions={newButton}
      />

      {isLoading ? (
        <LoadingBlock />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : total === 0 ? (
        <EmptyState
          icon="file"
          title="Nenhum orçamento ainda — crie o primeiro."
          action={newButton}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-line-soft p-3 sm:p-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-[9px] border border-line-soft bg-white px-3 text-muted focus-within:border-mint-dark focus-within:ring-[3px] focus-within:ring-mint/35 sm:h-[38px] sm:max-w-[340px]">
                <Icon name="search" size={15} />
                <input
                  type="search"
                  aria-label="Buscar por número ou cliente"
                  placeholder="Número ou cliente…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-[#8a93a5] sm:text-[13px]"
                />
              </label>
              <Segmented
                label="Tipo de documento"
                options={TYPE_OPTIONS}
                value={docType}
                onChange={setDocType}
                tone="light"
              />
            </div>
            <div
              role="group"
              aria-label="Filtrar por situação"
              className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 sm:mx-0 sm:flex-wrap sm:px-0"
            >
              <StatusChip
                label="Todos"
                count={counts.all}
                active={status === 'all'}
                onClick={() => setStatus('all')}
              />
              {QUOTE_STATUSES.map((value) => (
                <StatusChip
                  key={value}
                  label={QUOTE_STATUS_LABEL[value]}
                  count={counts[value] ?? 0}
                  active={status === value}
                  onClick={() => setStatus(value)}
                />
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted">
              Nenhum documento encontrado com esses filtros.
            </p>
          ) : (
            <>
              <QuotesTable
                quotes={filtered}
                totalFor={totalFor}
                paymentOf={(q) => paymentByQuote?.get(q.id)}
                imageOf={imageOf}
              />
              <ul className="divide-y divide-divider lg:hidden">
                {filtered.map((quote) => (
                  <QuoteCard
                    key={quote.id}
                    quote={quote}
                    total={totalFor(quote)}
                    payment={paymentByQuote?.get(quote.id)}
                    imageUrl={imageOf(quote)}
                  />
                ))}
              </ul>
            </>
          )}
        </Card>
      )}
    </PageBody>
  )
}

function StatusChip({
  label,
  count,
  active,
  onClick,
}: {
  label: string
  count: number
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`h-11 shrink-0 rounded-[9px] border px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark sm:h-[38px] ${
        active
          ? 'border-ink bg-ink font-semibold text-white'
          : 'border-line-soft bg-white font-medium text-ink-2 hover:border-dash'
      }`}
    >
      {label} <span className="opacity-70">{count}</span>
    </button>
  )
}

function PaymentBadge({ situation }: { situation: PaymentSituation | undefined }) {
  if (!situation) return null
  return (
    <Badge tone={PAYMENT_SITUATION_TONE[situation]}>{PAYMENT_SITUATION_LABEL[situation]}</Badge>
  )
}

function QuotesTable({
  quotes,
  totalFor,
  paymentOf,
  imageOf,
}: {
  quotes: Quote[]
  totalFor: (quote: Quote) => number
  paymentOf: (quote: Quote) => PaymentSituation | undefined
  imageOf: (quote: Quote) => string | null
}) {
  const navigate = useNavigate()
  return (
    <div className="hidden overflow-x-auto lg:block">
      <table className="w-full min-w-[920px] border-collapse text-sm">
        <thead>
          <tr className="bg-subtle text-left text-xs text-muted">
            <th scope="col" className="px-4 py-[11px] font-semibold">
              Número
            </th>
            <th scope="col" className="px-3 py-[11px] font-semibold">
              Cliente
            </th>
            <th scope="col" className="px-3 py-[11px] font-semibold">
              Tipo
            </th>
            <th scope="col" className="px-3 py-[11px] font-semibold">
              Situação
            </th>
            <th scope="col" className="px-3 py-[11px] font-semibold">
              Pagamento
            </th>
            <th scope="col" className="px-3 py-[11px] font-semibold">
              Criado em
            </th>
            <th scope="col" className="px-4 py-[11px] text-right font-semibold">
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {quotes.map((quote) => (
            <tr
              key={quote.id}
              onClick={() => void navigate(`/quotes/${quote.id}`)}
              className="cursor-pointer border-t border-divider hover:bg-subtle"
            >
              <td className="px-4 py-3 font-semibold text-ink">
                <Link
                  to={`/quotes/${quote.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
                >
                  {quoteNumber(quote)}
                </Link>
                {quote.is_quick ? <QuickBadge className="ml-2" /> : null}
              </td>
              <td className="px-3 py-3">
                <span className="flex items-center gap-3">
                  <Avatar
                    name={quote.client_name_snapshot}
                    src={imageOf(quote)}
                    fit="contain"
                    size={34}
                    variant="soft"
                  />
                  <span className="font-medium text-ink">{quote.client_name_snapshot}</span>
                </span>
              </td>
              <td className="px-3 py-3 text-muted">{docTypeLabel(quote.doc_type)}</td>
              <td className="px-3 py-3">
                <StatusBadge status={quote.status} />
              </td>
              <td className="px-3 py-3">
                <PaymentBadge situation={paymentOf(quote)} />
              </td>
              <td className="px-3 py-3 text-muted">{formatDate(quote.created_at)}</td>
              <td className="px-4 py-3 text-right font-semibold text-ink">
                {money(totalFor(quote))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function QuoteCard({
  quote,
  total,
  payment,
  imageUrl,
}: {
  quote: Quote
  total: number
  payment: PaymentSituation | undefined
  imageUrl: string | null
}) {
  return (
    <li>
      <Link
        to={`/quotes/${quote.id}`}
        className="flex min-h-[72px] items-center gap-3 px-4 py-3 hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-mint-dark"
      >
        <Avatar
          name={quote.client_name_snapshot}
          src={imageUrl}
          fit="contain"
          size={44}
          variant="soft"
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[15px] font-semibold text-ink">
              {quote.client_name_snapshot}
            </span>
            {quote.is_quick ? <QuickBadge className="shrink-0" /> : null}
          </span>
          <span className="block truncate text-[13px] text-muted">
            {docTypeLabel(quote.doc_type)} {quoteNumber(quote)} · {formatDate(quote.created_at)}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="font-display text-[15px] font-bold text-ink">{money(total)}</span>
          <span className="flex items-center gap-1">
            <PaymentBadge situation={payment} />
            <StatusBadge status={quote.status} />
          </span>
        </span>
      </Link>
    </li>
  )
}
