import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { AnimatedItem, AnimatedList, AnimatedRow } from '../../../components/motion/AnimatedList'
import { Badge } from '../../../components/ui/Badge'
import { Card, CardHeader } from '../../../components/ui/Card'
import { inputClass } from '../../../components/TextField'
import { publicAssetUrl } from '../../../lib/api/organizations'
import type { Product } from '../../../lib/api/products'
import { enterTransition, exitTransition } from '../../../lib/motion/tokens'
import type { QuoteItemLine } from '../../../lib/api/quotes'
import { daysLabel, money } from '../../../lib/format'
import {
  discountedUnit,
  discountLabel,
  isGift,
  listUnitPrice,
  toDiscount,
} from '../../../lib/quotes/discount'
import { AddItemSheet } from './AddItemSheet'
import { ItemDiscountSheet } from './ItemDiscountSheet'
import { QuickItemsEditor } from './QuickItemsEditor'
import type { ItemTiming } from './useItemTiming'
import { useItemTotalEditor } from './useItemTotalEditor'

type ItemsCardProps = {
  orgId: string
  quoteId: string
  docType: 'quote' | 'order'
  /** Orçamento rápido: itens digitados na tela (QuickItemsEditor) em vez do catálogo. */
  isQuick?: boolean
  items: QuoteItemLine[]
  products: Product[]
  tierList: number[]
  timingByItem: Record<string, ItemTiming | undefined>
  onChanged: () => Promise<void>
}

const TH = 'px-3 py-2.5 font-semibold'
const HIGHLIGHT = 'bg-mint-tint'
// Troca entre o estado vazio e a lista: um sai, depois o outro entra.
const SWAP = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: enterTransition },
  exit: { opacity: 0, transition: exitTransition },
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    !!target.closest('dialog[open]')
  )
}

/** Itens do documento: tabela no desktop, cartões no mobile, e a gaveta "Adicionar item". */
export function ItemsCard({
  orgId,
  quoteId,
  docType,
  isQuick = false,
  items,
  products,
  tierList,
  timingByItem,
  onChanged,
}: ItemsCardProps) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const [discountItemId, setDiscountItemId] = useState<string | null>(null)
  const discountItem = items.find((item) => item.id === discountItemId) ?? null
  const [announce, setAnnounce] = useState('')
  const [highlight, setHighlight] = useState<Set<string>>(new Set())
  const pendingPrevIds = useRef<Set<string> | null>(null)

  // Atalho "N": abre a gaveta de adicionar item (fora de campos de texto). No orçamento rápido
  // o QuickItemsEditor cuida do atalho (nova linha).
  useEffect(() => {
    if (isQuick) return
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey) return
      if (isTypingTarget(e.target)) return
      e.preventDefault()
      setSheetOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isQuick])

  // Destaca por um instante as linhas que acabaram de entrar.
  useEffect(() => {
    const prev = pendingPrevIds.current
    if (!prev) return
    const fresh = items.filter((i) => !prev.has(i.id)).map((i) => i.id)
    if (fresh.length === 0) return
    pendingPrevIds.current = null
    setHighlight(new Set(fresh))
    const timer = setTimeout(() => setHighlight(new Set()), 1600)
    return () => clearTimeout(timer)
  }, [items])

  async function handleQuickSaved() {
    pendingPrevIds.current = new Set(items.map((i) => i.id))
    await onChanged()
    setAnnounce('Itens adicionados.')
  }

  async function handleAdded(productName: string) {
    pendingPrevIds.current = new Set(items.map((i) => i.id))
    await onChanged()
    setAnnounce(`${productName} adicionado.`)
  }

  const addButton = (
    <Button
      size="sm"
      onClick={() => setSheetOpen(true)}
      title="Adicionar item (atalho: N)"
      className="max-lg:!h-11"
    >
      <Icon name="plus" size={15} strokeWidth={2.2} />
      Adicionar item
    </Button>
  )

  return (
    <Card className="overflow-hidden">
      <div className="px-4 pt-4 sm:px-[22px] sm:pt-[18px]">
        <CardHeader
          title="Itens"
          subtitle={
            items.length > 0
              ? `${items.length} ${items.length === 1 ? 'item' : 'itens'}`
              : undefined
          }
          action={items.length > 0 && !isQuick ? addButton : undefined}
        />
      </div>
      <p className="sr-only" role="status">
        {announce}
      </p>
      <AnimatePresence mode="wait" initial={false}>
        {items.length === 0 && isQuick ? null : items.length === 0 ? (
          <m.div
            key="empty"
            {...SWAP}
            className="mx-4 mb-4 flex flex-col items-center gap-3 rounded-xl border-[1.5px] border-dashed border-dash px-4 py-8 text-center sm:mx-[22px]"
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-mint-soft text-link">
              <Icon name="box" size={22} />
            </span>
            <div>
              <p className="text-[15px] font-semibold text-ink">Nenhum item ainda</p>
              <p className="mt-0.5 text-[13px] text-muted">
                Busque um produto do catálogo ou cadastre um novo sem sair daqui.
              </p>
            </div>
            {addButton}
          </m.div>
        ) : (
          <m.div key="list" {...SWAP}>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[620px] border-collapse text-sm">
                <thead>
                  <tr className="bg-subtle text-xs text-muted">
                    <th scope="col" className={`${TH} pl-[22px] text-left`}>
                      {isQuick ? 'Item' : 'Produto'}
                    </th>
                    <th scope="col" className={`${TH} text-right`}>
                      Qtd.
                    </th>
                    <th scope="col" className={`${TH} text-right`}>
                      Preço un.
                    </th>
                    {isQuick ? null : (
                      <th scope="col" className={`${TH} text-right`}>
                        Prazo
                      </th>
                    )}
                    <th scope="col" className={`${TH} text-right`}>
                      Total
                    </th>
                    <th scope="col" className="w-12 pr-[22px]">
                      <span className="sr-only">Remover</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <AnimatedList>
                    {items.map((item) => (
                      <AnimatedRow
                        key={item.id}
                        className={`border-t border-divider align-top transition-colors duration-700 ${highlight.has(item.id) ? HIGHLIGHT : ''}`}
                      >
                        {/* A key interna zera o editor quando o total muda, sem remontar a linha. */}
                        <ItemTableCells
                          key={item.total_snapshot}
                          item={item}
                          tierList={tierList}
                          timing={timingByItem[item.id]}
                          showTiming={!isQuick}
                          onChanged={onChanged}
                          onDiscount={(i) => setDiscountItemId(i.id)}
                        />
                      </AnimatedRow>
                    ))}
                  </AnimatedList>
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-divider px-4 lg:hidden">
              <AnimatedList>
                {items.map((item) => (
                  <AnimatedItem key={item.id} className="-mx-4">
                    <ItemCardRow
                      key={item.total_snapshot}
                      item={item}
                      tierList={tierList}
                      timing={timingByItem[item.id]}
                      onChanged={onChanged}
                      onDiscount={(i) => setDiscountItemId(i.id)}
                      highlighted={highlight.has(item.id)}
                    />
                  </AnimatedItem>
                ))}
              </AnimatedList>
            </ul>

            {isQuick ? null : (
              <div className="border-t border-divider px-4 py-3 sm:px-[22px]">
                <button
                  type="button"
                  onClick={() => setSheetOpen(true)}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-dash text-[13px] font-semibold text-muted transition-colors hover:border-mint-dark hover:bg-mint-tint hover:text-ink focus-visible:outline-2 focus-visible:outline-mint-dark"
                >
                  <Icon name="plus" size={16} strokeWidth={2.2} />
                  Adicionar item
                  <kbd className="ml-1 hidden rounded border border-line-soft bg-white px-1.5 font-sans text-[11px] text-muted lg:inline">
                    N
                  </kbd>
                </button>
              </div>
            )}
          </m.div>
        )}
      </AnimatePresence>

      {isQuick ? (
        <QuickItemsEditor
          orgId={orgId}
          quoteId={quoteId}
          initialRows={items.length === 0 ? 3 : 1}
          onChanged={handleQuickSaved}
        />
      ) : null}

      {discountItem ? (
        <ItemDiscountSheet
          key={discountItem.id}
          item={discountItem}
          onClose={() => setDiscountItemId(null)}
          onChanged={onChanged}
        />
      ) : null}

      {sheetOpen && !isQuick ? (
        <AddItemSheet
          open
          onClose={() => setSheetOpen(false)}
          orgId={orgId}
          quoteId={quoteId}
          docType={docType}
          products={products}
          documentProductIds={items.map((i) => i.product_id)}
          tierList={tierList}
          onAdded={handleAdded}
        />
      ) : null}
    </Card>
  )
}

function ItemThumb({ item, size }: { item: QuoteItemLine; size: string }) {
  return item.image_path ? (
    <img
      src={publicAssetUrl(item.image_path)}
      alt=""
      className={`${size} shrink-0 rounded-lg border border-line-soft bg-ice object-cover`}
    />
  ) : null
}

function tierNote(item: QuoteItemLine, tierList: number[]) {
  // Faixa B2B só faz sentido para itens do catálogo (itens rápidos não têm faixas).
  return item.product_id && tierList.includes(item.quantity) && item.quantity > 1
    ? `Faixa B2B ${item.quantity} un`
    : null
}

function timingText(timing: ItemTiming | undefined) {
  return timing ? daysLabel(timing.days, timing.hours) : '—'
}

/** Brinde: o valor cheio da linha, riscado, sob o total zerado. */
function GiftNote({ item }: { item: QuoteItemLine }) {
  return isGift(item) ? (
    <span className="block text-xs text-muted">
      brinde, valor <s>{money(item.list_total_snapshot)}</s>
    </span>
  ) : null
}

function GiftBadge({ item }: { item: QuoteItemLine }) {
  return isGift(item) ? <Badge tone="mint">Brinde</Badge> : null
}

function SuggestedNote({ item }: { item: QuoteItemLine }) {
  return item.is_custom_total ? (
    <span className="block text-xs text-muted">
      {item.product_id ? 'sugerido' : 'original'} {money(item.suggested_total_snapshot)}
    </span>
  ) : null
}

type RowProps = {
  item: QuoteItemLine
  tierList: number[]
  timing: ItemTiming | undefined
  onChanged: () => Promise<void>
  highlighted?: boolean
  /** Abre o editor de desconto do item (um só, fora da tabela). */
  onDiscount: (item: QuoteItemLine) => void
  /** Coluna Prazo (só no orçamento padrão; itens rápidos não têm prazo calculado). */
  showTiming?: boolean
}

function ItemTableCells({
  item,
  tierList,
  timing,
  onChanged,
  onDiscount,
  showTiming = true,
}: RowProps) {
  const editor = useItemTotalEditor(item, onChanged)
  const note = tierNote(item, tierList)
  const hasDiscount = toDiscount(item.discount_kind, item.discount_value) != null
  return (
    <>
      <td className="py-3 pr-3 pl-[22px]">
        <span className="flex items-start gap-2.5">
          <ItemThumb item={item} size="size-9" />
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-1.5 font-semibold text-ink">
              {item.product_name_snapshot}
              <GiftBadge item={item} />
            </span>
            {note ? <span className="block text-xs text-muted">{note}</span> : null}
            {editor.error ? <span className="block text-xs text-bad">{editor.error}</span> : null}
          </span>
        </span>
      </td>
      <td className="px-3 py-3 text-right whitespace-nowrap">{item.quantity} un</td>
      <td className="px-3 py-3 text-right whitespace-nowrap">
        <UnitPrice item={item} onEdit={() => onDiscount(item)} />
      </td>
      {showTiming ? (
        <td className="px-3 py-3 text-right whitespace-nowrap text-muted">{timingText(timing)}</td>
      ) : null}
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
            disabled={editor.busy || hasDiscount}
            title={hasDiscount ? 'Com desconto, ajuste pelo preço da unidade' : undefined}
            onChange={(e) => editor.setTotalInput(e.target.value)}
            onBlur={() => void editor.commitTotal()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        </div>
        <SuggestedNote item={item} />
        <GiftNote item={item} />
      </td>
      <td className="py-3 pr-[22px] text-right">
        <RemoveButton item={item} busy={editor.busy} onClick={editor.remove} />
      </td>
    </>
  )
}

function ItemCardRow({ item, tierList, timing, onChanged, onDiscount, highlighted }: RowProps) {
  const editor = useItemTotalEditor(item, onChanged)
  const note = tierNote(item, tierList)
  const hasDiscount = toDiscount(item.discount_kind, item.discount_value) != null
  return (
    <div className={`px-4 py-3 transition-colors duration-700 ${highlighted ? HIGHLIGHT : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <ItemThumb item={item} size="size-11" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5 text-[15px] font-semibold text-ink">
            {item.product_name_snapshot}
            <GiftBadge item={item} />
          </span>
          <span className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted">
            <UnitPrice item={item} onEdit={() => onDiscount(item)} compact />
            <span>
              / un · {item.quantity} un{timing ? ` · ${timingText(timing)}` : ''}
            </span>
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
            disabled={editor.busy || hasDiscount}
            onChange={(e) => editor.setTotalInput(e.target.value)}
            onBlur={() => void editor.commitTotal()}
          />
        </label>
        {item.is_custom_total ? <RevertButton busy={editor.busy} onClick={editor.revert} /> : null}
      </div>
      <SuggestedNote item={item} />
      <GiftNote item={item} />
      {editor.error ? <p className="mt-1 text-xs text-bad">{editor.error}</p> : null}
    </div>
  )
}

/**
 * Preço da unidade, que também abre o editor de desconto. Com desconto: preço original riscado,
 * preço final e o chip "−5%"/"−R$ 1,00".
 */
function UnitPrice({
  item,
  onEdit,
  compact = false,
}: {
  item: QuoteItemLine
  onEdit: () => void
  compact?: boolean
}) {
  const discount = toDiscount(item.discount_kind, item.discount_value)
  const unit = listUnitPrice(item)
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={
        discount
          ? `Editar desconto de ${item.product_name_snapshot}`
          : `Dar desconto em ${item.product_name_snapshot}`
      }
      className={`group inline-flex items-center gap-1.5 rounded-md text-left focus-visible:outline-2 focus-visible:outline-mint-dark ${
        compact
          ? 'min-h-8'
          : 'flex-col items-end gap-0.5 lg:-my-1 lg:px-1 lg:py-1 lg:hover:bg-mint-tint'
      }`}
    >
      {discount ? (
        <>
          <s className="text-xs text-muted">{money(unit)}</s>
          <span className="font-semibold text-ink">{money(discountedUnit(unit, discount))}</span>
          <span className="rounded-full bg-mint-soft px-1.5 py-0.5 text-[11px] font-semibold text-link-hover">
            {isGift(item) ? 'brinde' : `−${discountLabel(discount)}`}
          </span>
        </>
      ) : (
        <>
          <span className={compact ? 'text-muted' : 'text-ink'}>{money(unit)}</span>
          <span
            className={`inline-flex items-center gap-0.5 text-[11px] font-semibold text-link ${
              compact
                ? ''
                : 'lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-visible:opacity-100'
            }`}
          >
            <Icon name="tag" size={12} strokeWidth={2.2} />
            desconto
          </span>
        </>
      )}
    </button>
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
