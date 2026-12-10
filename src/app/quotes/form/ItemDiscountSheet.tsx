import { useState } from 'react'
import { Button } from '../../../components/Button'
import { inputClass } from '../../../components/TextField'
import { Segmented } from '../../../components/ui/Segmented'
import { Sheet } from '../../../components/ui/Sheet'
import { setQuoteItemDiscount, type QuoteItemLine } from '../../../lib/api/quotes'
import { friendlyError } from '../../../lib/errors'
import { money } from '../../../lib/format'
import {
  discountedLineTotal,
  discountedUnit,
  GIFT_DISCOUNT,
  isGift,
  itemDiscountError,
  listUnitPrice,
  toDiscount,
  type DiscountKind,
} from '../../../lib/quotes/discount'
import { parseMoneyInput } from '../../../lib/format'
import { ActionRow } from '../../../components/ui/ActionRow'

const KIND_OPTIONS = [
  { value: 'percent', label: '% Percentual' },
  { value: 'amount', label: 'R$ Valor por unidade' },
] as const

const PRESETS = [5, 10, 15]

type ItemDiscountSheetProps = {
  item: QuoteItemLine
  onClose: () => void
  onChanged: () => Promise<void>
}

/** Editor do desconto de um item: % do preço da unidade ou R$ por unidade, com prévia. */
export function ItemDiscountSheet({ item, onClose, onChanged }: ItemDiscountSheetProps) {
  const current = toDiscount(item.discount_kind, item.discount_value)
  const gift = isGift(item)
  const [kind, setKind] = useState<DiscountKind>(current?.kind ?? 'percent')
  const [text, setText] = useState(
    current ? current.value.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '',
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const unit = listUnitPrice(item)
  const value = parseMoneyInput(text)
  const draft = Number.isNaN(value) ? null : { kind, value }
  const validation = draft ? itemDiscountError(unit, draft) : null
  const finalUnit = discountedUnit(unit, draft)
  const finalTotal = discountedLineTotal(item.list_total_snapshot, item.quantity, draft)
  const saved = item.list_total_snapshot - finalTotal

  async function run(discount: { kind: DiscountKind; value: number } | null) {
    setBusy(true)
    setError(null)
    try {
      await setQuoteItemDiscount(item.id, discount)
      await onChanged()
      onClose()
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível aplicar o desconto.'))
      setBusy(false)
    }
  }

  function apply() {
    if (!draft || draft.value === 0) {
      if (current) void run(null)
      else onClose()
      return
    }
    if (validation) return
    void run(draft)
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={`Desconto em ${item.product_name_snapshot}`}
      placement="center"
      fit
      footer={
        <ActionRow>
          {current ? (
            <Button variant="secondary" disabled={busy} onClick={() => void run(null)}>
              {gift ? 'Remover brinde' : 'Remover desconto'}
            </Button>
          ) : null}
          {gift ? null : (
            <Button variant="secondary" disabled={busy} onClick={() => void run(GIFT_DISCOUNT)}>
              Marcar como brinde
            </Button>
          )}
          <Button disabled={busy || !!validation} onClick={apply}>
            {busy ? 'Aplicando…' : 'Aplicar desconto'}
          </Button>
        </ActionRow>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          apply()
        }}
        className="flex flex-col gap-4"
      >
        <Segmented
          label="Tipo de desconto"
          options={[...KIND_OPTIONS]}
          value={kind}
          onChange={setKind}
          tone="light"
          size="lg"
          className="w-full"
        />
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
          {kind === 'percent' ? 'Desconto (%)' : 'Desconto por unidade (R$)'}
          <input
            autoFocus
            inputMode="decimal"
            className={`${inputClass} max-sm:text-base`}
            placeholder={kind === 'percent' ? 'Ex.: 5' : 'Ex.: 1,00'}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-invalid={validation ? true : undefined}
          />
        </label>
        {kind === 'percent' ? (
          <div className="flex gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setText(String(preset))}
                aria-pressed={value === preset}
                className={`h-9 rounded-full px-4 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-mint-dark ${
                  value === preset
                    ? 'bg-ink text-white'
                    : 'border border-line-soft bg-white text-muted hover:text-ink'
                }`}
              >
                {preset}%
              </button>
            ))}
          </div>
        ) : null}
        {validation ? (
          <p role="alert" className="text-sm text-bad">
            {validation}
          </p>
        ) : null}

        <div aria-live="polite" className="rounded-[12px] bg-ice p-4 text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-muted">Preço da unidade</span>
            <span>
              {saved > 0 ? <s className="mr-2 text-muted">{money(unit)}</s> : null}
              <strong className="text-[17px] text-ink">{money(finalUnit)}</strong>
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-3">
            <span className="text-muted">Total ({item.quantity} un)</span>
            <span>
              <strong className="text-ink">{money(finalTotal)}</strong>
              {saved > 0 ? (
                <span className="ml-2 font-semibold text-link-hover">− {money(saved)}</span>
              ) : null}
            </span>
          </div>
        </div>
        <p className="text-[13px] text-muted">
          {gift
            ? 'Este item é um brinde: o valor aparece para o cliente, mas não entra no total.'
            : 'Brinde: o cliente vê o valor do item, mas ele não entra no total.'}
        </p>
        {error ? (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        ) : null}
      </form>
    </Sheet>
  )
}
