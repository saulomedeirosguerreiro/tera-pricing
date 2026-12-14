import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { Sheet } from '../../../components/ui/Sheet'
import type { Product } from '../../../lib/api/products'
import { addQuoteItem } from '../../../lib/api/quotes'
import { friendlyError } from '../../../lib/errors'
import { addItemSchema } from '../../../lib/validation/quotes'
import { ProductSearchList } from './ProductSearchList'
import { QuantityStep } from './QuantityStep'
import { QuickProductForm } from './QuickProductForm'
import { readRecentProducts, recentProductIds, rememberRecentProduct } from './recentProducts'
import { useConfirm } from '../../../components/ui/ConfirmDialog'
import { track } from '../../../lib/analytics/ga'

type Step =
  | { kind: 'search' }
  | { kind: 'quantity'; product: Product; created?: boolean }
  | { kind: 'create'; name: string }

type AddItemSheetProps = {
  open: boolean
  onClose: () => void
  orgId: string
  quoteId: string
  docType: 'quote' | 'order'
  products: Product[]
  /** product_id dos itens já no documento — aparecem primeiro em "Usados recentemente". */
  documentProductIds: (string | null)[]
  tierList: number[]
  onAdded: (productName: string) => Promise<void>
}

const CREATE_FORM_ID = 'quick-product-form'
const DISCARD_MESSAGE = 'Descartar o produto que você estava cadastrando?'

/**
 * Gaveta "Adicionar item": buscar produto → quantidade com prévia de preço → adicionar.
 * Se o produto não existe, cria um cadastro rápido ali mesmo e volta para a quantidade.
 */
export function AddItemSheet({
  open,
  onClose,
  orgId,
  quoteId,
  docType,
  products,
  documentProductIds,
  tierList,
  onAdded,
}: AddItemSheetProps) {
  const queryClient = useQueryClient()
  const initialStep = (): Step =>
    products.length === 0 ? { kind: 'create', name: '' } : { kind: 'search' }
  const defaultQty = tierList[0] ?? 1

  const [step, setStep] = useState<Step>(initialStep)
  const [query, setQuery] = useState('')
  const [quantity, setQuantity] = useState(defaultQty)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createDirty, setCreateDirty] = useState(false)
  const [creating, setCreating] = useState(false)
  const [history, setHistory] = useState<string[]>(() => readRecentProducts(orgId))

  const recentIds = useMemo(
    () => recentProductIds(documentProductIds, history),
    [documentProductIds, history],
  )

  const confirm = useConfirm()
  const confirmLeaveCreate = async () =>
    step.kind !== 'create' ||
    !createDirty ||
    (await confirm({
      title: DISCARD_MESSAGE,
      confirmLabel: 'Descartar',
      cancelLabel: 'Continuar cadastro',
      danger: true,
    }))

  async function requestClose() {
    if (!(await confirmLeaveCreate())) return
    onClose()
  }

  function pick(product: Product) {
    setError(null)
    setQuantity(defaultQty)
    setStep({ kind: 'quantity', product })
  }

  const handleCreated = useCallback(
    async (product: Product) => {
      await queryClient.invalidateQueries({ queryKey: ['products', orgId] })
      setCreateDirty(false)
      setError(null)
      setQuantity(defaultQty)
      setStep({ kind: 'quantity', product, created: true })
    },
    [queryClient, orgId, defaultQty],
  )

  async function add(keepOpen: boolean) {
    if (step.kind !== 'quantity') return
    const parsed = addItemSchema.safeParse({ product_id: step.product.id, quantity })
    if (!parsed.success) {
      setError(parsed.error.issues[0].message)
      return
    }
    setAdding(true)
    setError(null)
    try {
      await addQuoteItem(quoteId, parsed.data.product_id, parsed.data.quantity)
      track('quote_item_added', { source: 'product' })
      rememberRecentProduct(orgId, step.product.id)
      setHistory(readRecentProducts(orgId))
      await onAdded(step.product.name)
      if (keepOpen) {
        setQuery('')
        setStep({ kind: 'search' })
      } else {
        onClose()
      }
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível adicionar o item.'))
    } finally {
      setAdding(false)
    }
  }

  const docLabel = docType === 'order' ? 'pedido' : 'orçamento'
  const title =
    step.kind === 'create'
      ? 'Novo produto'
      : step.kind === 'quantity'
        ? 'Quantidade'
        : 'Adicionar item'

  const back =
    step.kind === 'search' || (step.kind === 'create' && products.length === 0) ? null : (
      <button
        type="button"
        onClick={() => {
          void confirmLeaveCreate().then((leave) => {
            if (leave) setStep({ kind: 'search' })
          })
        }}
        className="mb-3 inline-flex min-h-11 items-center gap-1 rounded-lg text-[13px] font-semibold text-link hover:text-link-hover focus-visible:outline-2 focus-visible:outline-mint-dark lg:min-h-8"
      >
        <Icon name="chevronLeft" size={16} strokeWidth={2} />
        Voltar para a busca
      </button>
    )

  const footer =
    step.kind === 'quantity' ? (
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button
          variant="secondary"
          size="lg"
          disabled={adding}
          onClick={() => void add(true)}
          className="sm:!h-11"
        >
          Adicionar e continuar
        </Button>
        <Button size="lg" disabled={adding} onClick={() => void add(false)} className="sm:!h-11">
          <Icon name="check" size={18} strokeWidth={2.2} />
          {adding ? 'Adicionando…' : `Adicionar ao ${docLabel}`}
        </Button>
      </div>
    ) : step.kind === 'create' ? (
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button
          variant="secondary"
          size="lg"
          onClick={() => void requestClose()}
          className="sm:!h-11"
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          form={CREATE_FORM_ID}
          size="lg"
          disabled={creating}
          className="sm:!h-11"
        >
          {creating ? 'Criando…' : 'Criar e escolher quantidade'}
          {creating ? null : <Icon name="arrowRight" size={18} strokeWidth={2} />}
        </Button>
      </div>
    ) : undefined

  return (
    <Sheet open={open} onClose={() => void requestClose()} title={title} footer={footer}>
      {open ? (
        <>
          {back}
          {step.kind === 'search' ? (
            <ProductSearchList
              products={products}
              recentIds={recentIds}
              query={query}
              onQuery={setQuery}
              onPick={pick}
              onCreate={(name) => {
                setCreateDirty(false)
                setStep({ kind: 'create', name })
              }}
            />
          ) : step.kind === 'quantity' ? (
            <>
              {step.created ? (
                <p
                  role="status"
                  className="mb-4 flex items-center gap-2 rounded-xl bg-mint-tint px-3.5 py-2.5 text-[13px] text-ink"
                >
                  <Icon name="check" size={16} strokeWidth={2.4} className="shrink-0 text-link" />
                  <span className="flex-1">Produto criado. Agora escolha a quantidade.</span>
                  <Link
                    to={`/products/${step.product.id}`}
                    target="_blank"
                    rel="noopener"
                    className="shrink-0 font-semibold text-link hover:text-link-hover"
                  >
                    Completar cadastro ↗
                  </Link>
                </p>
              ) : null}
              <QuantityStep
                key={step.product.id}
                product={step.product}
                tierList={tierList}
                quantity={quantity}
                onQuantity={setQuantity}
                onChangeProduct={() => setStep({ kind: 'search' })}
                error={error}
              />
            </>
          ) : (
            <QuickProductForm
              formId={CREATE_FORM_ID}
              orgId={orgId}
              initialName={step.name}
              onCreated={handleCreated}
              onDirtyChange={setCreateDirty}
              onSubmittingChange={setCreating}
            />
          )}
        </>
      ) : null}
    </Sheet>
  )
}
