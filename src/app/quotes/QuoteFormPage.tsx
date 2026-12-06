import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router'
import { Button } from '../../components/Button'
import { TextField } from '../../components/TextField'
import { createCustomer, listCustomers, type Customer } from '../../lib/api/customers'
import type { Organization } from '../../lib/api/organizations'
import { listProducts, type Product } from '../../lib/api/products'
import {
  addQuoteItem,
  createQuote,
  deleteQuote,
  deleteQuoteItem,
  getQuote,
  listQuoteItems,
  quoteNumber,
  setQuoteItemTotal,
  updateQuote,
  type Quote,
  type QuoteItemLine,
} from '../../lib/api/quotes'
import { useAuth } from '../../lib/auth/AuthProvider'
import { friendlyError } from '../../lib/errors'
import { useOrg } from '../../lib/org/OrgProvider'
import { money } from '../../lib/format'
import {
  addItemSchema,
  newCustomerNameSchema,
  quoteFormSchema,
  type QuoteFormInput,
} from '../../lib/validation/quotes'
import {
  PAYMENT_METHOD_PRESETS,
  addCustomPaymentMethod,
  removePaymentMethod,
  togglePaymentMethod,
} from '../../lib/quotes/paymentMethods'
import { downloadQuotePdf, QuoteDocumentPreview } from './QuoteDocument'

const asNumber = (value: string) => (value === '' ? NaN : Number(value))
const asNullableNumber = (value: string) => (value === '' ? null : Number(value))

export default function QuoteFormPage() {
  const { id } = useParams<{ id: string }>()
  const isEdit = !!id
  const { activeMembership } = useOrg()
  const org = activeMembership?.organization
  const { session } = useAuth()

  const { data: customers } = useQuery({
    queryKey: ['customers', org?.id],
    queryFn: () => listCustomers(org!.id),
    enabled: !!org,
  })
  const { data: existing, isLoading: loadingExisting } = useQuery({
    queryKey: ['quote', id],
    queryFn: () => getQuote(id!),
    enabled: isEdit,
  })

  if (!org || !customers) return null
  if (isEdit && loadingExisting) return <p className="p-6 text-sm text-muted">Carregando…</p>
  if (isEdit && !existing) return null

  if (!existing) {
    return (
      <NewQuoteForm
        orgId={org.id}
        customers={customers}
        org={org}
        userId={session?.user.id ?? null}
      />
    )
  }
  return <QuoteEditor org={org} customers={customers} quote={existing} />
}

/** Shared by the new-quote form and the editor's header card: pick an existing customer, or
 * create one inline, right where the quote is being put together — the flow requested when the
 * customers table was added in Fase 1. */
function CustomerPicker({
  customers,
  choice,
  onChoice,
  newName,
  onNewName,
  newContact,
  onNewContact,
  error,
}: {
  customers: Customer[]
  choice: string
  onChoice: (value: string) => void
  newName: string
  onNewName: (value: string) => void
  newContact: string
  onNewContact: (value: string) => void
  error: string | null
}) {
  return (
    <div>
      <label className="flex max-w-sm flex-col gap-1 text-sm font-medium text-muted">
        Cliente
        <select
          className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
          value={choice}
          onChange={(e) => onChoice(e.target.value)}
        >
          <option value="new">+ Novo cliente</option>
          {customers.map((customer) => (
            <option key={customer.id} value={customer.id}>
              {customer.name}
            </option>
          ))}
        </select>
      </label>
      {choice === 'new' ? (
        <div className="mt-2 grid grid-cols-2 gap-3">
          <TextField
            label="Nome do cliente"
            value={newName}
            onChange={(e) => onNewName(e.target.value)}
          />
          <TextField
            label="Contato"
            value={newContact}
            onChange={(e) => onNewContact(e.target.value)}
          />
        </div>
      ) : null}
      {error ? <p className="mt-1 text-xs text-bad">{error}</p> : null}
    </div>
  )
}

/** Badges, not checkboxes (explicit product decision): click a preset to toggle it, or type a
 * custom method and add it as its own removable badge. Shown on the PDF exactly as selected here. */
function PaymentMethodsField({
  value,
  onChange,
}: {
  value: string[]
  onChange: (next: string[]) => void
}) {
  const [customLabel, setCustomLabel] = useState('')
  const presetKeys = PAYMENT_METHOD_PRESETS.map((preset) => preset.key) as string[]
  const customMethods = value.filter((method) => !presetKeys.includes(method))

  function handleAddCustom() {
    const next = addCustomPaymentMethod(value, customLabel)
    if (next) {
      onChange(next)
      setCustomLabel('')
    }
  }

  return (
    <div>
      <p className="mb-2 text-sm font-medium text-muted">Formas de pagamento aceitas</p>
      <div className="flex flex-wrap gap-2">
        {PAYMENT_METHOD_PRESETS.map((preset) => {
          const active = value.includes(preset.key)
          return (
            <button
              key={preset.key}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(togglePaymentMethod(value, preset.key))}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                active ? 'bg-mint/20 text-mint-dark' : 'bg-ice text-muted'
              }`}
            >
              {preset.label}
            </button>
          )
        })}
        {customMethods.map((method) => (
          <span
            key={method}
            className="inline-flex items-center gap-1.5 rounded-full bg-mint/20 px-3 py-1.5 text-xs font-semibold text-mint-dark"
          >
            {method}
            <button
              type="button"
              onClick={() => onChange(removePaymentMethod(value, method))}
              aria-label={`Remover ${method}`}
              className="text-mint-dark/70 hover:text-mint-dark"
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <input
          className="w-52 rounded-lg border border-line px-2 py-1.5 text-xs text-ink"
          placeholder="Outra forma de pagamento"
          value={customLabel}
          onChange={(e) => setCustomLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              handleAddCustom()
            }
          }}
        />
        <button
          type="button"
          onClick={handleAddCustom}
          className="text-xs font-semibold text-mint-dark hover:underline"
        >
          + adicionar
        </button>
      </div>
    </div>
  )
}

function NewQuoteForm({
  orgId,
  customers,
  org,
  userId,
}: {
  orgId: string
  customers: Customer[]
  org: Organization
  userId: string | null
}) {
  const navigate = useNavigate()
  const [docType, setDocType] = useState<'quote' | 'order'>('quote')
  const [customerChoice, setCustomerChoice] = useState('new')
  const [newName, setNewName] = useState('')
  const [newContact, setNewContact] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleCreate() {
    setError(null)
    let customerId: string | null
    let clientName: string
    if (customerChoice === 'new') {
      const parsed = newCustomerNameSchema.safeParse(newName)
      if (!parsed.success) {
        setError(parsed.error.issues[0].message)
        return
      }
      setSubmitting(true)
      try {
        const created = await createCustomer(orgId, {
          name: parsed.data,
          contact: newContact.trim() || null,
        })
        customerId = created.id
        clientName = created.name
      } catch (err) {
        setError(friendlyError(err, 'Não foi possível criar o cliente.'))
        setSubmitting(false)
        return
      }
    } else {
      const found = customers.find((c) => c.id === customerChoice)
      if (!found) {
        setError('Selecione um cliente.')
        return
      }
      customerId = found.id
      clientName = found.name
      setSubmitting(true)
    }
    try {
      const created = await createQuote(orgId, {
        customer_id: customerId,
        client_name_snapshot: clientName,
        doc_type: docType,
        payment_terms: org.default_payment_terms,
        delivery_terms: org.default_delivery_terms,
        notes: org.default_notes,
        created_by: userId,
      })
      void navigate(`/quotes/${created.id}`, { replace: true })
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível criar o orçamento.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-xl p-6">
      <h1 className="mb-6 font-display text-2xl font-bold text-ink">Novo orçamento</h1>
      <div className="space-y-4 rounded-2xl border border-line bg-card p-5">
        <div className="inline-flex rounded-lg border border-line bg-ice p-1">
          <button
            type="button"
            className={`rounded-md px-3 py-1 text-xs font-semibold ${docType === 'quote' ? 'bg-ink text-white' : 'text-muted'}`}
            onClick={() => setDocType('quote')}
          >
            Orçamento
          </button>
          <button
            type="button"
            className={`rounded-md px-3 py-1 text-xs font-semibold ${docType === 'order' ? 'bg-ink text-white' : 'text-muted'}`}
            onClick={() => setDocType('order')}
          >
            Pedido
          </button>
        </div>
        <CustomerPicker
          customers={customers}
          choice={customerChoice}
          onChoice={setCustomerChoice}
          newName={newName}
          onNewName={setNewName}
          newContact={newContact}
          onNewContact={setNewContact}
          error={error}
        />
        <div className="flex gap-3">
          <Button disabled={submitting} onClick={() => void handleCreate()}>
            {submitting ? 'Criando…' : 'Criar orçamento'}
          </Button>
          <Button variant="ghost" onClick={() => void navigate('/quotes')}>
            Cancelar
          </Button>
        </div>
      </div>
    </div>
  )
}

function toFormValues(quote: Quote): QuoteFormInput {
  return {
    doc_type: quote.doc_type === 'order' ? 'order' : 'quote',
    client_contact: quote.client_contact,
    validity_days: quote.validity_days,
    payment_terms: quote.payment_terms,
    delivery_terms: quote.delivery_terms,
    notes: quote.notes,
    show_images: quote.show_images,
    modeling_on: quote.modeling_on,
    modeling_mode: quote.modeling_mode === 'fixed' ? 'fixed' : 'hours',
    modeling_hours: quote.modeling_hours,
    modeling_rate: quote.modeling_rate,
    modeling_fixed: quote.modeling_fixed,
    modeling_days: quote.modeling_days,
    modeling_desc: quote.modeling_desc,
    payment_methods: quote.payment_methods,
  }
}

function QuoteEditor({
  org,
  customers,
  quote,
}: {
  org: Organization
  customers: Customer[]
  quote: Quote
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [customerChoice, setCustomerChoice] = useState<string>(quote.customer_id ?? 'new')
  const [newCustomerName, setNewCustomerName] = useState('')
  const [newCustomerContact, setNewCustomerContact] = useState('')
  const [customerError, setCustomerError] = useState<string | null>(null)

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<QuoteFormInput>({
    resolver: zodResolver(quoteFormSchema),
    defaultValues: toFormValues(quote),
  })
  const modelingOn = watch('modeling_on')
  const modelingMode = watch('modeling_mode')
  const docType = watch('doc_type')
  const paymentMethods = watch('payment_methods')
  const [downloading, setDownloading] = useState(false)

  const { data: items } = useQuery({
    queryKey: ['quote-items', quote.id],
    queryFn: () => listQuoteItems(quote.id),
  })
  const { data: products } = useQuery({
    queryKey: ['products', org.id],
    queryFn: () => listProducts(org.id),
  })

  async function invalidateItems() {
    await queryClient.invalidateQueries({ queryKey: ['quote-items', quote.id] })
    await queryClient.invalidateQueries({ queryKey: ['quote-item-totals', org.id] })
  }

  async function onSubmit(values: QuoteFormInput) {
    setError(null)
    setCustomerError(null)
    let customerId: string | null
    let clientName: string
    try {
      if (customerChoice === 'new') {
        const parsed = newCustomerNameSchema.safeParse(newCustomerName)
        if (!parsed.success) {
          setCustomerError(parsed.error.issues[0].message)
          return
        }
        const created = await createCustomer(org.id, {
          name: parsed.data,
          contact: newCustomerContact.trim() || null,
        })
        customerId = created.id
        clientName = created.name
      } else {
        const found = customers.find((c) => c.id === customerChoice)
        if (!found) {
          setCustomerError('Selecione um cliente.')
          return
        }
        customerId = found.id
        clientName = found.name
      }
      await updateQuote(quote.id, {
        ...values,
        customer_id: customerId,
        client_name_snapshot: clientName,
      })
      await queryClient.invalidateQueries({ queryKey: ['quote', quote.id] })
      await queryClient.invalidateQueries({ queryKey: ['quotes', org.id] })
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível salvar.'))
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Excluir o orçamento ${quoteNumber(quote)}?`)) return
    await deleteQuote(quote.id)
    await queryClient.invalidateQueries({ queryKey: ['quotes', org.id] })
    void navigate('/quotes')
  }

  async function handleDownload() {
    setDownloading(true)
    try {
      await downloadQuotePdf({ org, quote, items: items ?? [], products: products ?? [] })
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="grid gap-6 p-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-start">
      <div className="space-y-5">
        <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} noValidate className="space-y-5">
          <section className="rounded-2xl border border-line bg-card p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h1 className="font-display text-xl font-bold text-ink">
                {docType === 'order' ? 'Pedido' : 'Orçamento'} Nº {quoteNumber(quote)}
              </h1>
              <div className="inline-flex rounded-lg border border-line bg-ice p-1">
                <button
                  type="button"
                  className={`rounded-md px-3 py-1 text-xs font-semibold ${docType === 'quote' ? 'bg-ink text-white' : 'text-muted'}`}
                  onClick={() => setValue('doc_type', 'quote')}
                >
                  Orçamento
                </button>
                <button
                  type="button"
                  className={`rounded-md px-3 py-1 text-xs font-semibold ${docType === 'order' ? 'bg-ink text-white' : 'text-muted'}`}
                  onClick={() => setValue('doc_type', 'order')}
                >
                  Pedido
                </button>
              </div>
            </div>
            <CustomerPicker
              customers={customers}
              choice={customerChoice}
              onChoice={setCustomerChoice}
              newName={newCustomerName}
              onNewName={setNewCustomerName}
              newContact={newCustomerContact}
              onNewContact={setNewCustomerContact}
              error={customerError}
            />
            <div className="mt-3">
              <TextField
                label="Contato deste pedido"
                placeholder="pessoa, telefone ou e-mail"
                {...register('client_contact')}
              />
            </div>
          </section>

          <QuoteItems
            quoteId={quote.id}
            items={items ?? []}
            products={products ?? []}
            onChanged={invalidateItems}
          />

          <section className="rounded-2xl border border-line bg-card p-5">
            <label className="flex items-center gap-3">
              <input type="checkbox" {...register('modeling_on')} />
              <h2 className="text-sm font-semibold text-ink">Cobrar modelagem 3D</h2>
            </label>
            {modelingOn ? (
              <div className="mt-3 space-y-3">
                <label className="flex max-w-xs flex-col gap-1 text-sm font-medium text-muted">
                  Forma de cobrança
                  <select
                    className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
                    {...register('modeling_mode')}
                  >
                    <option value="hours">Por hora</option>
                    <option value="fixed">Valor fechado</option>
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {modelingMode === 'fixed' ? (
                    <TextField
                      label="Valor da modelagem (R$)"
                      type="number"
                      step="0.01"
                      {...register('modeling_fixed', { setValueAs: asNumber })}
                    />
                  ) : (
                    <>
                      <TextField
                        label="Horas de modelagem"
                        type="number"
                        step="0.1"
                        {...register('modeling_hours', { setValueAs: asNumber })}
                      />
                      <TextField
                        label={`Valor da hora (vazio usa R$ ${org.default_model_rate}/h)`}
                        type="number"
                        step="0.01"
                        placeholder="padrão"
                        {...register('modeling_rate', { setValueAs: asNullableNumber })}
                      />
                    </>
                  )}
                  <TextField
                    label="Prazo (dias)"
                    type="number"
                    step="1"
                    {...register('modeling_days', { setValueAs: asNumber })}
                  />
                </div>
                <TextField label="Descrição no orçamento" {...register('modeling_desc')} />
              </div>
            ) : null}
          </section>

          <section className="rounded-2xl border border-line bg-card p-5">
            <h2 className="mb-3 text-sm font-semibold text-ink">Condições</h2>
            <div className="grid grid-cols-2 gap-3">
              <TextField
                label="Validade (dias)"
                type="number"
                step="1"
                error={errors.validity_days?.message}
                {...register('validity_days', { setValueAs: asNumber })}
              />
            </div>
            <TextField label="Pagamento" {...register('payment_terms')} />
            <TextField label="Entrega" {...register('delivery_terms')} />
            <div className="mb-3">
              <PaymentMethodsField
                value={paymentMethods}
                onChange={(next) => setValue('payment_methods', next, { shouldDirty: true })}
              />
            </div>
            <label className="mb-3 flex flex-col gap-1 text-sm font-medium text-muted">
              Observações
              <textarea
                className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-mint-dark focus:ring-2 focus:ring-mint"
                rows={3}
                {...register('notes')}
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-muted">
              <input type="checkbox" {...register('show_images')} /> Mostrar imagens no PDF
            </label>
          </section>

          {error ? <p className="text-sm text-bad">{error}</p> : null}
          <div className="flex gap-3">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Salvando…' : 'Salvar'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => void navigate('/quotes')}>
              Voltar
            </Button>
            <Button type="button" variant="ghost" onClick={() => void handleDelete()}>
              Excluir
            </Button>
          </div>
        </form>
      </div>

      <aside>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Documento</p>
          <Button
            type="button"
            variant="ghost"
            disabled={downloading}
            onClick={() => void handleDownload()}
          >
            {downloading ? 'Gerando…' : 'Baixar PDF'}
          </Button>
        </div>
        <div
          className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm"
          style={{ height: 560 }}
        >
          <QuoteDocumentPreview
            org={org}
            quote={quote}
            items={items ?? []}
            products={products ?? []}
          />
        </div>
      </aside>
    </div>
  )
}

function QuoteItems({
  quoteId,
  items,
  products,
  onChanged,
}: {
  quoteId: string
  items: QuoteItemLine[]
  products: Product[]
  onChanged: () => Promise<void>
}) {
  const [productId, setProductId] = useState(products[0]?.id ?? '')
  const [quantity, setQuantity] = useState(10)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleAdd() {
    const parsed = addItemSchema.safeParse({ product_id: productId || products[0]?.id, quantity })
    if (!parsed.success) {
      setError(parsed.error.issues[0].message)
      return
    }
    setAdding(true)
    setError(null)
    try {
      await addQuoteItem(quoteId, parsed.data.product_id, parsed.data.quantity)
      await onChanged()
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível adicionar o item.'))
    } finally {
      setAdding(false)
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <h2 className="mb-3 text-sm font-semibold text-ink">Itens</h2>
      {items.length === 0 ? (
        <p className="mb-3 text-sm text-muted">Nenhum item ainda.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="mb-3 w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className="pb-2">
                  Produto
                </th>
                <th scope="col" className="pb-2 text-right">
                  Quantidade
                </th>
                <th scope="col" className="pb-2 text-right">
                  Preço un.
                </th>
                <th scope="col" className="pb-2 text-right">
                  Total
                </th>
                <th scope="col" className="pb-2"></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <QuoteItemRow key={item.id} item={item} onChanged={onChanged} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {products.length === 0 ? (
        <p className="text-xs text-muted">Cadastre um produto antes de adicionar itens.</p>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium text-muted">
            Produto
            <select
              className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
              value={productId || products[0]?.id}
              onChange={(e) => setProductId(e.target.value)}
            >
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-muted">
            Quantidade
            <input
              type="number"
              min={1}
              step="1"
              className="w-24 rounded-lg border border-line px-3 py-2 text-sm text-ink"
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
            />
          </label>
          <Button type="button" disabled={adding} onClick={() => void handleAdd()}>
            {adding ? 'Adicionando…' : '+ Item'}
          </Button>
        </div>
      )}
      {error ? <p className="mt-2 text-sm text-bad">{error}</p> : null}
    </section>
  )
}

function QuoteItemRow({
  item,
  onChanged,
}: {
  item: QuoteItemLine
  onChanged: () => Promise<void>
}) {
  const [totalInput, setTotalInput] = useState(item.total_snapshot.toFixed(2))
  const [busy, setBusy] = useState(false)

  async function commitTotal() {
    const value = Number(totalInput.replace(',', '.'))
    if (!Number.isFinite(value) || value < 0) {
      setTotalInput(item.total_snapshot.toFixed(2))
      return
    }
    if (value === item.total_snapshot) return
    setBusy(true)
    try {
      await setQuoteItemTotal(item.id, value)
      await onChanged()
    } finally {
      setBusy(false)
    }
  }

  async function revert() {
    setBusy(true)
    try {
      await setQuoteItemTotal(item.id, null)
      await onChanged()
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm(`Remover "${item.product_name_snapshot}" do orçamento?`)) return
    await deleteQuoteItem(item.id)
    await onChanged()
  }

  return (
    <tr className="border-t border-line/60">
      <td className="py-2">{item.product_name_snapshot}</td>
      <td className="py-2 text-right">{item.quantity} un</td>
      <td className="py-2 text-right">{money(item.unit_price_snapshot)}</td>
      <td className="py-2 text-right">
        <div className="flex items-center justify-end gap-2">
          <input
            className="w-24 rounded-lg border border-line px-2 py-1 text-right text-sm"
            value={totalInput}
            disabled={busy}
            onChange={(e) => setTotalInput(e.target.value)}
            onBlur={() => void commitTotal()}
          />
          {item.is_custom_total ? (
            <button
              type="button"
              className="text-xs text-mint-dark hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
              onClick={() => void revert()}
              title="Voltar ao valor sugerido"
              aria-label="Voltar ao valor sugerido"
            >
              ↺
            </button>
          ) : null}
        </div>
        {item.is_custom_total ? (
          <p className="text-xs text-muted">sugerido {money(item.suggested_total_snapshot)}</p>
        ) : null}
      </td>
      <td className="py-2 text-right">
        <button
          type="button"
          className="text-muted hover:text-bad"
          onClick={() => void remove()}
          aria-label="Remover item"
        >
          ✕
        </button>
      </td>
    </tr>
  )
}
