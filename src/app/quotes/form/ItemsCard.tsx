import { useState } from 'react'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { Badge } from '../../../components/ui/Badge'
import { Card, CardHeader } from '../../../components/ui/Card'
import { inputClass } from '../../../components/TextField'
import type { Product } from '../../../lib/api/products'
import { addQuoteItem, type QuoteItemLine } from '../../../lib/api/quotes'
import { friendlyError } from '../../../lib/errors'
import { daysLabel, money } from '../../../lib/format'
import { addItemSchema } from '../../../lib/validation/quotes'
import type { ItemTiming } from './useItemTiming'
import { useItemTotalEditor } from './useItemTotalEditor'

type ItemsCardProps = {
  quoteId: string
  items: QuoteItemLine[]
  products: Product[]
  tierList: number[]
  timingByItem: Record<string, ItemTiming | undefined>
  onChanged: () => Promise<void>
}

const TH = 'px-3 py-2.5 font-semibold'

/** Itens do documento: tabela no desktop, cartões no mobile, e a linha de "adicionar produto". */
export function ItemsCard({
  quoteId,
  items,
  products,
  tierList,
  timingByItem,
  onChanged,
}: ItemsCardProps) {
  return (
    <Card className="overflow-hidden">
      <div className="px-4 pt-4 sm:px-[22px] sm:pt-[18px]">
        <CardHeader title="Itens" />
      </div>
      {items.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted sm:px-[22px]">Nenhum item ainda.</p>
      ) : (
        <>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[620px] border-collapse text-sm">
              <thead>
                <tr className="bg-subtle text-xs text-muted">
                  <th scope="col" className={`${TH} pl-[22px] text-left`}>
                    Produto
                  </th>
                  <th scope="col" className={`${TH} text-right`}>
                    Qtd.
                  </th>
                  <th scope="col" className={`${TH} text-right`}>
                    Preço un.
                  </th>
                  <th scope="col" className={`${TH} text-right`}>
                    Prazo
                  </th>
                  <th scope="col" className={`${TH} text-right`}>
                    Total
                  </th>
                  <th scope="col" className="w-12 pr-[22px]">
                    <span className="sr-only">Remover</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <ItemTableRow
                    key={`${item.id}-${item.total_snapshot}`}
                    item={item}
                    tierList={tierList}
                    timing={timingByItem[item.id]}
                    onChanged={onChanged}
                  />
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-divider px-4 lg:hidden">
            {items.map((item) => (
              <ItemCardRow
                key={`${item.id}-${item.total_snapshot}`}
                item={item}
                tierList={tierList}
                timing={timingByItem[item.id]}
                onChanged={onChanged}
              />
            ))}
          </ul>
        </>
      )}
      <AddItemRow quoteId={quoteId} products={products} onChanged={onChanged} />
    </Card>
  )
}

function tierNote(item: QuoteItemLine, tierList: number[]) {
  return tierList.includes(item.quantity) && item.quantity > 1
    ? `Faixa B2B ${item.quantity} un`
    : null
}

function timingText(timing: ItemTiming | undefined) {
  return timing ? daysLabel(timing.days, timing.hours) : '—'
}

function SuggestedNote({ item }: { item: QuoteItemLine }) {
  return item.is_custom_total ? (
    <span className="block text-xs text-muted">
      sugerido {money(item.suggested_total_snapshot)}
    </span>
  ) : null
}

type RowProps = {
  item: QuoteItemLine
  tierList: number[]
  timing: ItemTiming | undefined
  onChanged: () => Promise<void>
}

function ItemTableRow({ item, tierList, timing, onChanged }: RowProps) {
  const editor = useItemTotalEditor(item, onChanged)
  const note = tierNote(item, tierList)
  return (
    <tr className="border-t border-divider align-top">
      <td className="py-3 pr-3 pl-[22px]">
        <span className="block font-semibold text-ink">{item.product_name_snapshot}</span>
        {note ? <span className="block text-xs text-muted">{note}</span> : null}
        {editor.error ? <span className="block text-xs text-bad">{editor.error}</span> : null}
      </td>
      <td className="px-3 py-3 text-right whitespace-nowrap">{item.quantity} un</td>
      <td className="px-3 py-3 text-right whitespace-nowrap">{money(item.unit_price_snapshot)}</td>
      <td className="px-3 py-3 text-right whitespace-nowrap text-muted">{timingText(timing)}</td>
      <td className="px-3 py-3 text-right">
        <div className="flex items-center justify-end gap-1">
          {item.is_custom_total ? (
            <RevertButton busy={editor.busy} onClick={editor.revert} />
          ) : null}
          <input
            aria-label={`Total de ${item.product_name_snapshot}`}
            inputMode="decimal"
            className={`${inputClass} !h-9 !w-28 text-right font-semibold`}
            value={editor.totalInput}
            disabled={editor.busy}
            onChange={(e) => editor.setTotalInput(e.target.value)}
            onBlur={() => void editor.commitTotal()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        </div>
        <SuggestedNote item={item} />
      </td>
      <td className="py-3 pr-[22px] text-right">
        <RemoveButton item={item} busy={editor.busy} onClick={editor.remove} />
      </td>
    </tr>
  )
}

function ItemCardRow({ item, tierList, timing, onChanged }: RowProps) {
  const editor = useItemTotalEditor(item, onChanged)
  const note = tierNote(item, tierList)
  return (
    <li className="py-3">
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold text-ink">
            {item.product_name_snapshot}
          </span>
          <span className="block text-[13px] text-muted">
            {money(item.unit_price_snapshot)} / un · {item.quantity} un
            {timing ? ` · ${timingText(timing)}` : ''}
          </span>
          {note ? (
            <Badge tone="mint" className="mt-1">
              {note}
            </Badge>
          ) : null}
        </span>
        <RemoveButton item={item} busy={editor.busy} onClick={editor.remove} />
      </div>
      <div className="mt-2 flex items-center gap-2">
        <label className="flex flex-1 items-center gap-2 text-[13px] text-muted">
          Total
          <input
            inputMode="decimal"
            aria-label={`Total de ${item.product_name_snapshot}`}
            className={`${inputClass} !h-11 flex-1 text-right max-sm:text-base font-semibold`}
            value={editor.totalInput}
            disabled={editor.busy}
            onChange={(e) => editor.setTotalInput(e.target.value)}
            onBlur={() => void editor.commitTotal()}
          />
        </label>
        {item.is_custom_total ? <RevertButton busy={editor.busy} onClick={editor.revert} /> : null}
      </div>
      <SuggestedNote item={item} />
      {editor.error ? <p className="mt-1 text-xs text-bad">{editor.error}</p> : null}
    </li>
  )
}

const ICON_BUTTON =
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors focus-visible:outline-2 focus-visible:outline-mint-dark disabled:opacity-50 lg:h-9 lg:w-9'

function RevertButton({ busy, onClick }: { busy: boolean; onClick: () => Promise<void> }) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void onClick()}
      title="Voltar ao valor sugerido"
      aria-label="Voltar ao valor sugerido"
      className={`${ICON_BUTTON} text-link hover:bg-mint-soft`}
    >
      <span aria-hidden="true" className="text-base leading-none">
        ↺
      </span>
    </button>
  )
}

function RemoveButton({
  item,
  busy,
  onClick,
}: {
  item: QuoteItemLine
  busy: boolean
  onClick: () => Promise<void>
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void onClick()}
      aria-label={`Remover ${item.product_name_snapshot}`}
      className={`${ICON_BUTTON} hover:bg-[#fdf3f3] hover:text-bad`}
    >
      <Icon name="trash" size={16} />
    </button>
  )
}

function AddItemRow({
  quoteId,
  products,
  onChanged,
}: {
  quoteId: string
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
    <div className="border-t border-divider bg-subtle px-4 py-4 sm:px-[22px]">
      {products.length === 0 ? (
        <p className="text-xs text-muted">Cadastre um produto antes de adicionar itens.</p>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-[200px] flex-1 flex-col gap-1.5 text-[13px] font-medium text-label">
            Produto
            <select
              className={`${inputClass} !h-11 max-sm:text-base sm:!h-10`}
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
          <label className="flex w-28 flex-col gap-1.5 text-[13px] font-medium text-label">
            Quantidade
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step="1"
              className={`${inputClass} !h-11 max-sm:text-base sm:!h-10`}
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
            />
          </label>
          <Button
            variant="secondary"
            disabled={adding}
            onClick={() => void handleAdd()}
            className="!h-11 sm:!h-10"
          >
            <Icon name="plus" size={15} strokeWidth={2.2} />
            {adding ? 'Adicionando…' : 'Adicionar produto'}
          </Button>
        </div>
      )}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-bad">
          {error}
        </p>
      ) : null}
    </div>
  )
}
