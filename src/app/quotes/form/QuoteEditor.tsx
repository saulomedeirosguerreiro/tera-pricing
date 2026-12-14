import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { usePageCrumb } from '../../../components/layout/crumbContext'
import { canSeeCosts } from '../../../components/layout/nav'
import { QuickBadge, StatusBadge } from '../../../components/ui/Badge'
import { PageBody } from '../../../components/ui/PageHeader'
import { Segmented } from '../../../components/ui/Segmented'
import { tiers } from '../../../lib/calc/tiers'
import { createCustomer, type Customer } from '../../../lib/api/customers'
import { publicAssetUrl, type Organization } from '../../../lib/api/organizations'
import type { Seller } from '../../../lib/api/sellers'
import { listFilamentsForProducts, listProducts } from '../../../lib/api/products'
import {
  deleteQuote,
  listQuoteItemCosts,
  listQuoteItems,
  quoteNumber,
  updateQuote,
  updateQuoteStatus,
  type Quote,
} from '../../../lib/api/quotes'
import { friendlyError } from '../../../lib/errors'
import { daysLabel, money } from '../../../lib/format'
import { useOrg } from '../../../lib/org/OrgProvider'
import { docTypeLabel, type QuoteStatus } from '../../../lib/quotes/status'
import { markCommissionsPaid, undoCommissionPayment } from '../../../lib/api/commissions'
import { invalidateFinance } from '../../../lib/api/finance'
import { commissionAmount } from '../../../lib/quotes/commission'
import { commissionStatusOf, paidCommissionAlert } from '../../../lib/quotes/commissionReport'
import { costSummary, type CostSummary } from '../../../lib/quotes/costSummary'
import {
  discountLabel,
  documentDiscountAmount,
  giftsValue,
  isGift,
  toDiscount,
} from '../../../lib/quotes/discount'
import { productKind } from '../../../lib/validation/products'
import { materialSummary } from '../../../lib/quotes/materials'
import { freightMode, modelingTotal as calcModelingTotal } from '../../../lib/quotes/totals'
import { buildWhatsappMessage, whatsappUrl } from '../../../lib/quotes/whatsapp'
import {
  newCustomerNameSchema,
  quoteFormSchema,
  type QuoteFormInput,
} from '../../../lib/validation/quotes'
import type { QuoteDocumentData } from '../QuoteDocument'
import { downloadQuotePdf, quotePdfFilename, savePdf } from '../quotePdf'
import { QuotePreviewSheet } from '../preview/QuotePreviewSheet'
import { CommissionPanel } from './CommissionPanel'
import { useActiveAccounts } from '../../finance/financeHelpers'
import { SalePanel } from './SalePanel'
import { ConditionsCard } from './ConditionsCard'
import { ItemsCard } from './ItemsCard'
import { MaterialsPanel } from './MaterialsPanel'
import { ModelingCard } from './ModelingCard'
import { StatusStepper } from './StatusStepper'
import { SummaryAside } from './SummaryAside'
import { useItemTiming } from './useItemTiming'
import { previewQuote, quoteHeaderPatch } from './quotePatch'
import { useConfirm } from '../../../components/ui/ConfirmDialog'
import { track } from '../../../lib/analytics/ga'

const DOC_TYPE_OPTIONS = [
  { value: 'quote', label: 'Orçamento' },
  { value: 'order', label: 'Pedido' },
] as const

const finite = (value: number) => (Number.isFinite(value) ? value : 0)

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
    discount_kind:
      quote.discount_kind === 'percent' || quote.discount_kind === 'amount'
        ? quote.discount_kind
        : null,
    discount_value: quote.discount_value,
    freight_mode: freightMode(quote.freight_mode),
    freight_value: quote.freight_value ?? null,
    seller_id: quote.seller_id,
    delivery_days: quote.delivery_days,
    has_artwork: quote.has_artwork,
    commission_rate: quote.commission_rate,
  }
}

type QuoteEditorProps = {
  org: Organization
  customers: Customer[]
  sellers: Seller[]
  quote: Quote
}

/** Editor de /quotes/:id: situação, cliente e condições, modelagem, itens e resumo. */
export function QuoteEditor({ org, customers, sellers, quote }: QuoteEditorProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { activeMembership } = useOrg()
  const showCosts = canSeeCosts(activeMembership?.role)
  const commissionAccounts = useActiveAccounts(org.id, showCosts)
  const number = quoteNumber(quote)
  usePageCrumb(number)

  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [customerChoice, setCustomerChoice] = useState<string>(quote.customer_id ?? 'new')
  const [newCustomerName, setNewCustomerName] = useState('')
  const [newCustomerContact, setNewCustomerContact] = useState('')
  const [customerError, setCustomerError] = useState<string | null>(null)
  const [statusBusy, setStatusBusy] = useState(false)
  const [paymentBusy, setPaymentBusy] = useState(false)
  const [converting, setConverting] = useState(false)
  const [sending, setSending] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [preview, setPreview] = useState<{
    data: QuoteDocumentData
    values: QuoteFormInput
  } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const form = useForm<QuoteFormInput>({
    resolver: zodResolver(quoteFormSchema),
    defaultValues: toFormValues(quote),
  })
  const { handleSubmit, watch, setValue, formState, trigger, getValues, reset } = form
  const docType = watch('doc_type')
  const modeling = {
    on: watch('modeling_on'),
    mode: watch('modeling_mode'),
    hours: watch('modeling_hours'),
    rate: watch('modeling_rate'),
    fixed: watch('modeling_fixed'),
    days: watch('modeling_days'),
  }
  const discountKind = watch('discount_kind')
  const sellerId = watch('seller_id')
  const commissionRate = watch('commission_rate')
  const discountValue = watch('discount_value')
  const freightKind = watch('freight_mode')
  const freightValue = watch('freight_value')

  const { data: items } = useQuery({
    queryKey: ['quote-items', quote.id],
    queryFn: () => listQuoteItems(quote.id),
  })
  const { data: products } = useQuery({
    queryKey: ['products', org.id],
    queryFn: () => listProducts(org.id),
  })
  const { data: costRows } = useQuery({
    queryKey: ['quote-item-costs', quote.id],
    queryFn: () => listQuoteItemCosts([quote.id]),
    enabled: showCosts,
  })
  const itemList = useMemo(() => items ?? [], [items])
  // Materiais para produção (orçamento e pedido, uso interno): filamento por cor dos produtos dos itens.
  const hasItems = itemList.length > 0
  const productIds = [
    ...new Set(itemList.flatMap((item) => (item.product_id ? [item.product_id] : []))),
  ].sort()
  const { data: filaments, isLoading: filamentsLoading } = useQuery({
    queryKey: ['quote-filaments', productIds],
    queryFn: () => listFilamentsForProducts(productIds),
    enabled: hasItems,
  })
  // Acessórios/embalagens não são impressos: ficam fora do resumo de filamento, em vez de
  // aparecerem como "item sem dados de filamento".
  const accessoryIds = new Set(
    (products ?? []).filter((p) => productKind(p.kind) === 'accessory').map((p) => p.id),
  )
  const printedItems = itemList.filter(
    (item) => !(item.product_id && accessoryIds.has(item.product_id)),
  )
  const materials = filaments ? materialSummary(printedItems, filaments) : null
  const { byItem, totals: timing } = useItemTiming(itemList)
  const tierList = useMemo(() => tiers(org.quantity_tiers), [org.quantity_tiers])

  const itemsSubtotal = itemList.reduce((sum, item) => sum + item.total_snapshot, 0)
  const giftsTotal = giftsValue(itemList)
  const modelingValue = modeling.on
    ? finite(
        calcModelingTotal(
          {
            on: true,
            mode: modeling.mode,
            hours: finite(modeling.hours),
            rate: modeling.rate != null && Number.isFinite(modeling.rate) ? modeling.rate : null,
            fixed: finite(modeling.fixed),
          },
          org.default_model_rate,
        ),
      )
    : null
  const subtotal = itemsSubtotal + (modelingValue ?? 0)
  const discount = toDiscount(discountKind, discountValue)
  const discountAmount = documentDiscountAmount(subtotal, discount)
  // Frete cobrado: soma no total depois do desconto; fica fora da comissão e da margem.
  const freight = freightKind === 'charged' ? finite(freightValue ?? 0) : 0
  const netTotal = subtotal - discountAmount
  const total = netTotal + freight
  const sellerName = sellerId
    ? (sellers.find((s) => s.id === sellerId)?.name ??
      (sellerId === quote.seller_id ? quote.seller_name_snapshot : null))
    : null
  const liveCommission = commissionAmount(netTotal, commissionRate)
  const productionDays = timing.days + (modeling.on ? finite(modeling.days) : 0)
  const productionTime =
    itemList.length === 0 && !modeling.on ? '—' : daysLabel(productionDays, timing.hours)

  const costs: CostSummary | null = useMemo(() => {
    // Orçamento rápido: itens digitados não têm custo — sem custo, margem seria falsa (100%).
    if (!showCosts || !costRows || quote.is_quick) return null
    return costSummary(costRows, subtotal, netTotal)
  }, [showCosts, costRows, subtotal, netTotal, quote.is_quick])

  async function refreshQuote() {
    await queryClient.invalidateQueries({ queryKey: ['quote', quote.id] })
    // Aceitar, cancelar ou mudar o total do pedido mexe na venda e na comissão a pagar.
    await invalidateFinance(queryClient, org.id)
  }

  async function invalidateItems() {
    await queryClient.invalidateQueries({ queryKey: ['quote-items', quote.id] })
    await queryClient.invalidateQueries({ queryKey: ['quote-item-costs', quote.id] })
    await queryClient.invalidateQueries({ queryKey: ['quote-item-totals', org.id] })
    await invalidateFinance(queryClient, org.id)
  }

  async function payCommission(paidOn: string, accountId: string) {
    if (unsaved) {
      setError('Salve as alterações antes de registrar o pagamento da comissão.')
      return
    }
    setPaymentBusy(true)
    setError(null)
    try {
      await markCommissionsPaid([quote.id], paidOn, accountId)
      track('commission_paid', { count: 1 })
      await refreshQuote()
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível registrar o pagamento.'))
    } finally {
      setPaymentBusy(false)
    }
  }

  const confirm = useConfirm()
  async function undoPayment() {
    const ok = await confirm({
      title: 'Desfazer o pagamento?',
      body: 'A comissão volta a ficar a pagar.',
      confirmLabel: 'Desfazer pagamento',
      danger: true,
    })
    if (!ok) return
    setPaymentBusy(true)
    setError(null)
    try {
      await undoCommissionPayment(quote.id)
      await refreshQuote()
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível desfazer o pagamento.'))
    } finally {
      setPaymentBusy(false)
    }
  }

  async function changeStatus(next: QuoteStatus) {
    setStatusBusy(true)
    setError(null)
    try {
      await updateQuoteStatus(quote.id, { status: next })
      track('quote_status_changed', { from: quote.status, to: next })
      await refreshQuote()
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível mudar a situação.'))
    } finally {
      setStatusBusy(false)
    }
  }

  async function convertToOrder() {
    setConverting(true)
    setError(null)
    try {
      await updateQuoteStatus(quote.id, { doc_type: 'order' })
      track('quote_converted_to_order', { items_count: itemList.length })
      setValue('doc_type', 'order')
      await refreshQuote()
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível converter em pedido.'))
    } finally {
      setConverting(false)
    }
  }

  /** Salva o cabeçalho; devolve se deu certo (a pré-visualização baixa o PDF só depois). */
  async function onSubmit(values: QuoteFormInput): Promise<boolean> {
    setError(null)
    setSaved(false)
    setCustomerError(null)
    try {
      let customerId: string
      let clientName: string
      if (customerChoice === 'new') {
        const parsed = newCustomerNameSchema.safeParse(newCustomerName)
        if (!parsed.success) {
          setCustomerError(parsed.error.issues[0].message)
          return false
        }
        const created = await createCustomer(org.id, {
          name: parsed.data,
          contact: newCustomerContact.trim() || null,
          show_name_with_logo: true,
        })
        customerId = created.id
        clientName = created.name
        setCustomerChoice(created.id)
        await queryClient.invalidateQueries({ queryKey: ['customers', org.id] })
      } else {
        const found = customers.find((c) => c.id === customerChoice)
        if (!found) {
          setCustomerError('Selecione um cliente.')
          return false
        }
        customerId = found.id
        clientName = found.name
      }
      await updateQuote(
        quote.id,
        quoteHeaderPatch(quote, values, sellers, {
          customer_id: customerId,
          client_name_snapshot: clientName,
        }),
      )
      // Os valores salvos viram a nova base: o formulário deixa de estar "alterado".
      reset(values)
      await refreshQuote()
      setSaved(true)
      return true
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível salvar.'))
      return false
    }
  }

  /** Foto/logo atual do cadastro do cliente e se o nome aparece ao lado dela, para o PDF. */
  function clientBranding(customerId: string | null) {
    const customer = customers.find((c) => c.id === customerId)
    return {
      clientImageUrl: customer?.image_path ? publicAssetUrl(customer.image_path) : null,
      // Tolerante a banco sem a coluna ainda: só esconde o nome com um false explícito.
      clientShowName: customer?.show_name_with_logo !== false,
    }
  }

  /** Cliente que o documento mostraria agora (escolhido na tela, mesmo sem salvar). */
  function currentCustomer() {
    if (customerChoice === 'new') {
      const name = newCustomerName.trim()
      return { customer_id: null, client_name_snapshot: name || quote.client_name_snapshot }
    }
    const found = customers.find((c) => c.id === customerChoice)
    return {
      customer_id: found?.id ?? quote.customer_id,
      client_name_snapshot: found?.name ?? quote.client_name_snapshot,
    }
  }

  const customerChanged = customerChoice !== (quote.customer_id ?? 'new')
  // doc_type compara com o salvo: "Converter em pedido" grava direto no banco, sem o Salvar.
  const unsaved =
    Object.keys(formState.dirtyFields).some((field) => field !== 'doc_type') ||
    docType !== quote.doc_type ||
    customerChanged

  /** Abre a pré-visualização com o que está na tela. Campo inválido: mostra o erro, não abre. */
  async function openPreview() {
    setError(null)
    if (!(await trigger())) return
    const values = quoteFormSchema.parse(getValues())
    setPreview({
      values,
      data: {
        ...pdfData,
        quote: previewQuote(quote, values, sellers, currentCustomer()),
        // Cliente escolhido na tela, mesmo sem salvar; "novo cliente" ainda não tem foto.
        ...clientBranding(customerChoice === 'new' ? null : customerChoice),
      },
    })
  }

  async function downloadFromPreview(blob: Blob) {
    if (!preview) return
    if (unsaved && !(await onSubmit(preview.values))) {
      setPreview(null)
      return
    }
    savePdf(blob, quotePdfFilename(preview.data.quote))
    track('quote_pdf_downloaded', { from: 'preview' })
  }

  async function handleDelete() {
    const sure = await confirm({
      title: `Excluir o orçamento ${number}?`,
      confirmLabel: 'Excluir orçamento',
      danger: true,
    })
    if (!sure) return
    try {
      await deleteQuote(quote.id)
      await invalidateFinance(queryClient, org.id)
      void navigate('/quotes')
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível excluir.'))
    }
  }

  const pdfData = {
    org,
    quote,
    items: itemList,
    products: products ?? [],
    ...clientBranding(quote.customer_id),
  }

  async function handleDownload() {
    setDownloading(true)
    try {
      await downloadQuotePdf(pdfData)
      track('quote_pdf_downloaded', { from: 'editor' })
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível gerar o PDF.'))
    } finally {
      setDownloading(false)
    }
  }

  async function handleWhatsapp() {
    const message = buildWhatsappMessage({
      orgName: org.name,
      docLabel: docTypeLabel(quote.doc_type),
      number,
      clientName: quote.client_name_snapshot,
      items: itemList.map((item) => {
        const itemDiscount = toDiscount(item.discount_kind, item.discount_value)
        return {
          name: item.product_name_snapshot,
          quantity: item.quantity,
          total: item.total_snapshot,
          listTotal: item.list_total_snapshot,
          gift: isGift(item),
          discount: itemDiscount
            ? `${discountLabel(itemDiscount)}${itemDiscount.kind === 'amount' ? '/un' : ''}`
            : undefined,
        }
      }),
      discount: discount ? { label: discountLabel(discount), amount: discountAmount } : null,
      freight: freightKind === 'free' ? 'free' : freight,
      total,
      validityDays: quote.validity_days,
      paymentMethods: quote.payment_methods,
    })
    window.open(whatsappUrl(quote.client_contact, message), '_blank', 'noopener')
    track('share', { method: 'whatsapp', content_type: 'quote' })
    setSending(true)
    setNotice(null)
    try {
      await downloadQuotePdf(pdfData)
      setNotice('PDF baixado — anexe na conversa.')
      if (quote.status === 'draft') {
        await updateQuoteStatus(quote.id, { status: 'sent' })
        track('quote_status_changed', { from: 'draft', to: 'sent' })
        await refreshQuote()
      }
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível gerar o PDF.'))
    } finally {
      setSending(false)
    }
  }

  const title = `${docTypeLabel(docType)} Nº ${number}`

  return (
    <PageBody>
      <header className="mb-4 flex flex-wrap items-center gap-2 sm:gap-3">
        <Link
          to="/quotes"
          aria-label="Voltar para Orçamentos"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-xl text-ink hover:bg-divider focus-visible:outline-2 focus-visible:outline-mint-dark lg:hidden"
        >
          <Icon name="chevronLeft" size={22} />
        </Link>
        <h1 className="min-w-0 flex-1 font-display text-[20px] font-bold tracking-tight text-ink sm:flex-none sm:text-[28px]">
          {title}
        </h1>
        <StatusBadge status={quote.status} />
        {quote.is_quick ? <QuickBadge /> : null}
        <div className="hidden flex-1 lg:block" />
        <Segmented
          label="Tipo de documento"
          options={[...DOC_TYPE_OPTIONS]}
          value={docType}
          onChange={(value) => setValue('doc_type', value, { shouldDirty: true })}
          tone="light"
        />
        <div className="hidden items-center gap-3 lg:flex">
          <Button variant="secondary" onClick={() => void openPreview()}>
            <Icon name="eye" size={16} />
            Pré-visualizar
          </Button>
          <Button variant="secondary" disabled={downloading} onClick={() => void handleDownload()}>
            <Icon name="download" size={16} />
            {downloading ? 'Gerando…' : 'Baixar PDF'}
          </Button>
          <Button type="submit" form="quote-form" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
        <Button
          variant="secondary"
          size="sm"
          className="!h-11 lg:hidden"
          onClick={() => void openPreview()}
        >
          Pré-visualizar
        </Button>
      </header>

      <div className="flex flex-col gap-4 sm:gap-5">
        <StatusStepper
          status={quote.status}
          isOrder={quote.doc_type === 'order'}
          busy={statusBusy}
          onChange={(s) => void changeStatus(s)}
        />

        <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(340px,2fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <FormProvider {...form}>
              <form
                id="quote-form"
                noValidate
                onSubmit={(e) => void handleSubmit(onSubmit)(e)}
                className="flex flex-col gap-4"
              >
                <ConditionsCard
                  defaultDeliveryTerms={org.default_delivery_terms}
                  customer={{
                    customers,
                    choice: customerChoice,
                    onChoice: setCustomerChoice,
                    newName: newCustomerName,
                    onNewName: setNewCustomerName,
                    newContact: newCustomerContact,
                    onNewContact: setNewCustomerContact,
                    error: customerError,
                  }}
                  seller={{ sellers, defaultRate: org.default_commission_rate }}
                />
                <ModelingCard defaultModelRate={org.default_model_rate} />
              </form>
            </FormProvider>

            <ItemsCard
              orgId={org.id}
              docType={docType}
              isQuick={quote.is_quick}
              quoteId={quote.id}
              items={itemList}
              products={products ?? []}
              tierList={tierList}
              timingByItem={byItem}
              onChanged={invalidateItems}
            />

            {error ? (
              <p role="alert" className="text-sm text-bad">
                {error}
              </p>
            ) : null}
            {saved && !formState.isDirty ? (
              <p role="status" className="text-sm text-link-hover">
                Alterações salvas.
              </p>
            ) : null}
            <div className="flex flex-wrap gap-3">
              <Button
                type="submit"
                form="quote-form"
                size="lg"
                className="flex-1 sm:flex-none"
                disabled={formState.isSubmitting}
              >
                {formState.isSubmitting ? 'Salvando…' : 'Salvar'}
              </Button>
              <Button size="lg" variant="danger" onClick={() => void handleDelete()}>
                <Icon name="trash" size={16} />
                Excluir
              </Button>
            </div>
          </div>

          <SummaryAside
            itemCount={itemList.length}
            itemsSubtotal={itemsSubtotal}
            giftsTotal={giftsTotal}
            modelingTotal={modelingValue}
            discount={{
              kind: discountKind,
              value: discountValue,
              amount: discountAmount,
              error: formState.errors.discount_value?.message,
              onChange: (kind, value) => {
                setValue('discount_kind', kind, { shouldDirty: true })
                setValue('discount_value', value, { shouldDirty: true })
              },
            }}
            freight={{ mode: freightKind, amount: freight }}
            total={total}
            commission={
              sellerId && sellerName ? (
                <CommissionPanel
                  sellerName={sellerName}
                  rate={commissionRate}
                  liveAmount={liveCommission}
                  status={commissionStatusOf(quote)}
                  storedAmount={quote.commission_amount}
                  paidAt={quote.commission_paid_at}
                  alert={paidCommissionAlert(quote, liveCommission)}
                  isOrder={quote.doc_type === 'order'}
                  canPay={showCosts}
                  busy={paymentBusy}
                  accounts={commissionAccounts}
                  onPay={(paidOn, accountId) => void payCommission(paidOn, accountId)}
                  onUndo={() => void undoPayment()}
                />
              ) : null
            }
            finance={
              quote.doc_type === 'order' ? (
                <SalePanel orgId={org.id} quoteId={quote.id} manager={showCosts} />
              ) : null
            }
            materials={
              hasItems ? <MaterialsPanel summary={materials} loading={filamentsLoading} /> : null
            }
            productionTime={productionTime}
            costs={costs}
            notice={notice}
            sending={sending}
            converting={converting}
            canConvert={quote.doc_type !== 'order'}
            quick={quote.is_quick}
            onWhatsapp={() => void handleWhatsapp()}
            onConvert={() => void convertToOrder()}
          />
        </div>
      </div>

      <div className="h-40 lg:hidden" aria-hidden="true" />
      <div className="fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom))] z-20 border-t border-line-soft bg-white px-4 py-3 sm:px-8 lg:hidden">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="flex items-center gap-2 text-[13px] text-muted">
            {quote.is_quick ? 'Total' : `Total · ${productionTime}`}
            {discount && discountAmount > 0 ? (
              <span className="rounded-full bg-mint-soft px-2 py-0.5 text-[11px] font-semibold text-link-hover">
                −{discountLabel(discount)}
              </span>
            ) : null}
          </span>
          <span className="font-display text-[26px] leading-tight font-bold text-ink">
            {money(total)}
          </span>
        </div>
        <div className="flex gap-3">
          <Button
            variant="secondary"
            size="lg"
            className="flex-1"
            disabled={downloading}
            onClick={() => void handleDownload()}
          >
            {downloading ? 'Gerando…' : 'PDF'}
          </Button>
          <Button
            variant="accent"
            size="lg"
            className="flex-[2]"
            disabled={sending}
            onClick={() => void handleWhatsapp()}
          >
            <Icon name="message" size={18} />
            {sending ? 'Preparando…' : 'Enviar no WhatsApp'}
          </Button>
        </div>
      </div>

      {preview ? (
        <QuotePreviewSheet
          title={`Pré-visualização — ${title}`}
          data={preview.data}
          unsaved={unsaved}
          onDownload={downloadFromPreview}
          onClose={() => setPreview(null)}
        />
      ) : null}
    </PageBody>
  )
}
