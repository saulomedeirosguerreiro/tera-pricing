import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../../components/EmptyState'
import { Icon } from '../../components/icons'
import { canSeeCosts } from '../../components/layout/nav'
import { SelectField, TextField } from '../../components/TextField'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { PageBody, PageHeader } from '../../components/ui/PageHeader'
import { Sheet } from '../../components/ui/Sheet'
import { listCustomers } from '../../lib/api/customers'
import { financeKeys, invalidateFinance } from '../../lib/api/finance'
import { createSale, deleteSale, listSales, updateSale, type Sale } from '../../lib/api/sales'
import { friendlyError } from '../../lib/errors'
import {
  PAYMENT_SITUATION_LABEL,
  PAYMENT_SITUATION_TONE,
  salePaymentSituation,
  saleUnplannedAmount,
  type PaymentSituation,
} from '../../lib/finance/entries'
import { money } from '../../lib/format'
import { useOrg } from '../../lib/org/OrgProvider'
import { formatDay, todayIso } from '../../lib/quotes/commissionReport'
import { normalizeSearch } from '../../lib/text'
import { fieldErrors, saleSchema, type SaleFormValues } from '../../lib/validation/finance'
import {
  inRange,
  initialPeriod,
  moneyText,
  rangeOf,
  tdClass,
  thClass,
  type FormMessage,
} from '../finance/financeHelpers'
import { Message, MoneyField, PeriodFilter, Stat, StatStrip } from '../finance/financeShared'
import { ExportMenu } from '../finance/export/ExportMenu'
import { salesExport } from '../../lib/finance/export'
import { SaleLedger } from './SaleLedger'
import { ActionRow } from '../../components/ui/ActionRow'
import { useConfirm } from '../../components/ui/ConfirmDialog'

type SituationFilter = 'all' | PaymentSituation | 'cancelled'
const SITUATION_OPTIONS: { value: SituationFilter; label: string }[] = [
  { value: 'all', label: 'Todas as situações' },
  { value: 'unpaid', label: 'Em aberto' },
  { value: 'partial', label: 'Parciais' },
  { value: 'paid', label: 'Pagas' },
  { value: 'cancelled', label: 'Canceladas' },
]

export function SaleBadge({ sale }: { sale: Sale }) {
  if (sale.status === 'cancelled') return <Badge tone="slate">Cancelada</Badge>
  const situation = salePaymentSituation(sale)
  return (
    <Badge tone={PAYMENT_SITUATION_TONE[situation]}>{PAYMENT_SITUATION_LABEL[situation]}</Badge>
  )
}

/** Vendas: o que foi vendido e quanto disso já entrou. A venda aberta fica na URL (?id=). */
export default function SalesPage() {
  const { activeMembership } = useOrg()
  const org = activeMembership?.organization
  const allowed = canSeeCosts(activeMembership?.role)
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('id')

  const salesQuery = useQuery({
    queryKey: financeKeys.sales(org?.id),
    queryFn: () => listSales(org!.id),
    enabled: !!org && allowed,
  })
  const [period, setPeriod] = useState(initialPeriod)
  const [situation, setSituation] = useState<SituationFilter>('all')
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Sale | 'new' | null>(null)
  const [message, setMessage] = useState<FormMessage>(null)

  const range = rangeOf(period)
  const sales = useMemo(() => salesQuery.data ?? [], [salesQuery.data])
  const inPeriod = useMemo(
    () => sales.filter((sale) => inRange(sale.sold_on, range)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sales, range?.from, range?.to],
  )
  const listed = useMemo(() => {
    const term = normalizeSearch(search)
    return inPeriod.filter((sale) => {
      if (situation === 'cancelled' && sale.status !== 'cancelled') return false
      if (situation !== 'all' && situation !== 'cancelled') {
        if (sale.status === 'cancelled' || salePaymentSituation(sale) !== situation) return false
      }
      return (
        !term ||
        normalizeSearch(
          `${sale.customer_name_snapshot} ${sale.order_number_snapshot ?? ''} ${sale.description ?? ''}`,
        ).includes(term)
      )
    })
  }, [inPeriod, situation, search])

  if (!org) return null
  const orgId = org.id

  if (!allowed) {
    return (
      <PageBody>
        <PageHeader title="Vendas" />
        <EmptyState
          icon="lock"
          title="Acesso restrito"
          description="As vendas e os recebimentos são visíveis só para proprietário e admin."
        />
      </PageBody>
    )
  }

  const activeInPeriod = inPeriod.filter((sale) => sale.status === 'active')
  const sum = (pick: (sale: Sale) => number) =>
    Math.round(activeInPeriod.reduce((total, sale) => total + pick(sale), 0) * 100) / 100
  const selected = sales.find((sale) => sale.id === selectedId) ?? null
  const open = (id: string | null) => setParams(id ? { id } : {}, { replace: true })

  async function remove(sale: Sale) {
    const ok = await confirm({
      title: `Excluir a venda de ${money(sale.total_amount)} para ${sale.customer_name_snapshot}?`,
      confirmLabel: 'Excluir venda',
      danger: true,
    })
    if (!ok) return
    setMessage(null)
    try {
      await deleteSale(sale.id)
      open(null)
      await invalidateFinance(queryClient, orgId)
    } catch (err) {
      setMessage({ kind: 'error', text: friendlyError(err, 'Não foi possível excluir a venda.') })
    }
  }

  let content
  if (salesQuery.isLoading) {
    content = <LoadingBlock />
  } else if (salesQuery.isError) {
    content = <ErrorState onRetry={() => void salesQuery.refetch()} />
  } else if (listed.length === 0) {
    content = (
      <EmptyState
        icon="tag"
        title="Nenhuma venda com esses filtros"
        description="Uma venda nasce quando um pedido é aceito. Você também pode registrar uma venda avulsa."
      />
    )
  } else {
    content = (
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-sm">
            <thead>
              <tr className="bg-subtle text-left text-xs text-muted">
                <th scope="col" className={thClass}>
                  Data
                </th>
                <th scope="col" className={thClass}>
                  Cliente
                </th>
                <th scope="col" className={`${thClass} text-right`}>
                  Total
                </th>
                <th scope="col" className={`${thClass} text-right`}>
                  Recebido
                </th>
                <th scope="col" className={`${thClass} text-right`}>
                  A receber
                </th>
                <th scope="col" className={thClass}>
                  Situação
                </th>
              </tr>
            </thead>
            <tbody>
              {listed.map((sale) => (
                <tr
                  key={sale.id}
                  onClick={() => open(sale.id)}
                  className="cursor-pointer border-t border-divider hover:bg-subtle"
                >
                  <td className={`${tdClass} whitespace-nowrap text-muted`}>
                    {formatDay(sale.sold_on)}
                  </td>
                  <td className={tdClass}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        open(sale.id)
                      }}
                      className="rounded text-left font-semibold text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
                    >
                      {sale.customer_name_snapshot}
                    </button>
                    <span className="block text-[13px] text-muted">
                      {sale.order_number_snapshot
                        ? `Pedido ${sale.order_number_snapshot}`
                        : 'Venda avulsa'}
                      {sale.description ? ` · ${sale.description}` : ''}
                    </span>
                  </td>
                  <td
                    className={`${tdClass} text-right font-semibold ${sale.status === 'cancelled' ? 'text-muted line-through' : 'text-ink'}`}
                  >
                    {money(sale.total_amount)}
                  </td>
                  <td className={`${tdClass} text-right text-link-hover`}>
                    {money(sale.received_amount)}
                  </td>
                  <td className={`${tdClass} text-right`}>{money(sale.receivable_open_amount)}</td>
                  <td className={tdClass}>
                    <SaleBadge sale={sale} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    )
  }

  return (
    <PageBody>
      <PageHeader
        title="Vendas"
        subtitle="O que foi vendido e quanto disso já foi recebido"
        actions={
          <div className="flex flex-wrap gap-3">
            <ExportMenu
              disabled={listed.length === 0}
              build={() =>
                salesExport(listed, {
                  company: org.name ?? '',
                  range,
                  today: todayIso(),
                  filters: [
                    situation !== 'all'
                      ? `Situação: ${SITUATION_OPTIONS.find((o) => o.value === situation)?.label}`
                      : null,
                    search.trim() ? `Busca: ${search.trim()}` : null,
                  ].filter((f): f is string => f != null),
                })
              }
            />
            <Button onClick={() => setEditing('new')}>
              <Icon name="plus" size={16} />
              Venda avulsa
            </Button>
          </div>
        }
      />
      <section
        aria-label="Filtros"
        className="mb-4 flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end"
      >
        <PeriodFilter label="Data da venda" state={period} onChange={setPeriod} />
        <SelectField
          label="Situação"
          value={situation}
          onChange={(e) => setSituation(e.target.value as SituationFilter)}
          wrapperClassName="lg:w-[200px]"
        >
          {SITUATION_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
        <label className="flex flex-1 flex-col gap-1.5 text-[13px] font-medium text-label lg:min-w-[200px]">
          Buscar
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cliente, pedido ou descrição"
            className="h-10 rounded-[9px] border border-line bg-white px-3 text-base font-normal text-ink outline-none focus:border-mint-dark sm:text-sm"
          />
        </label>
      </section>

      <div className="flex flex-col gap-4">
        <StatStrip>
          <Stat label="Vendido" value={money(sum((s) => s.total_amount))} />
          <Stat label="Recebido" value={money(sum((s) => s.received_amount))} tone="good" />
          <Stat label="A receber" value={money(sum((s) => s.receivable_open_amount))} />
          <Stat
            label="Sem previsão"
            value={money(sum((s) => Math.max(0, saleUnplannedAmount(s))))}
            tone="warn"
          />
        </StatStrip>
        <Message message={message} />
        {content}
      </div>

      {selected ? (
        <Sheet
          open
          onClose={() => open(null)}
          title={`Venda · ${selected.customer_name_snapshot}`}
          wide
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] text-muted">
                {formatDay(selected.sold_on)} ·{' '}
                {selected.order_number_snapshot
                  ? `Pedido ${selected.order_number_snapshot}`
                  : 'Venda avulsa'}
                {selected.description ? ` · ${selected.description}` : ''}
              </p>
              <span className="flex flex-wrap items-center gap-3">
                <SaleBadge sale={selected} />
                {selected.quote_id ? (
                  <Link
                    to={`/quotes/${selected.quote_id}`}
                    className="text-[13px] font-semibold text-link hover:underline"
                  >
                    Abrir pedido
                  </Link>
                ) : (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => setEditing(selected)}>
                      Editar
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => void remove(selected)}>
                      Excluir
                    </Button>
                  </>
                )}
              </span>
            </div>
            <SaleLedger sale={selected} />
          </div>
        </Sheet>
      ) : null}

      {editing ? (
        <SaleSheet
          key={editing === 'new' ? 'new' : editing.id}
          orgId={orgId}
          sale={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onCreated={(id) => open(id)}
        />
      ) : null}
    </PageBody>
  )
}

function SaleSheet({
  orgId,
  sale,
  onClose,
  onCreated,
}: {
  orgId: string
  sale: Sale | null
  onClose: () => void
  onCreated: (id: string) => void
}) {
  const queryClient = useQueryClient()
  const customersQuery = useQuery({
    queryKey: ['customers', orgId],
    queryFn: () => listCustomers(orgId),
  })
  const [values, setValues] = useState<SaleFormValues>({
    customer_name_snapshot: sale?.customer_name_snapshot ?? '',
    customer_id: sale?.customer_id ?? '',
    description: sale?.description ?? '',
    total_amount: sale ? moneyText(sale.total_amount) : '',
    sold_on: sale?.sold_on ?? todayIso(),
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<FormMessage>(null)
  const [busy, setBusy] = useState(false)
  const customers = customersQuery.data ?? []
  const set = (key: keyof SaleFormValues, value: string) =>
    setValues((prev) => ({ ...prev, [key]: value }))

  async function save() {
    // O nome digitado que bate com um cliente cadastrado liga a venda a ele.
    const match = customers.find(
      (c) => normalizeSearch(c.name) === normalizeSearch(values.customer_name_snapshot.trim()),
    )
    const parsed = saleSchema.safeParse({ ...values, customer_id: match?.id ?? '' })
    if (!parsed.success) return setErrors(fieldErrors(parsed.error))
    setErrors({})
    setBusy(true)
    setMessage(null)
    try {
      if (sale) {
        await updateSale(sale.id, parsed.data)
      } else {
        onCreated(await createSale(orgId, parsed.data))
      }
      await invalidateFinance(queryClient, orgId)
      onClose()
    } catch (err) {
      setMessage({ kind: 'error', text: friendlyError(err, 'Não foi possível salvar a venda.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={sale ? 'Editar venda' : 'Venda avulsa'}
      placement="center"
      fit
      footer={
        <ActionRow>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </ActionRow>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-[13px] text-muted">
          Para vendas que não passaram por um pedido. Vendas de pedidos são criadas sozinhas quando
          o pedido é aceito.
        </p>
        <TextField
          label="Cliente"
          list="sale-customers"
          value={values.customer_name_snapshot}
          error={errors.customer_name_snapshot}
          onChange={(e) => set('customer_name_snapshot', e.target.value)}
        />
        <datalist id="sale-customers">
          {customers.map((customer) => (
            <option key={customer.id} value={customer.name} />
          ))}
        </datalist>
        <div className="grid grid-cols-2 gap-4">
          <MoneyField
            label="Valor da venda"
            value={values.total_amount}
            error={errors.total_amount}
            onChange={(e) => set('total_amount', e.target.value)}
          />
          <TextField
            label="Data da venda"
            type="date"
            value={values.sold_on}
            error={errors.sold_on}
            onChange={(e) => set('sold_on', e.target.value)}
          />
        </div>
        <TextField
          label="Descrição (opcional)"
          placeholder="Ex.: 120 unidades da Sagrada Família"
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
        />
        <Message message={message} />
      </div>
    </Sheet>
  )
}
