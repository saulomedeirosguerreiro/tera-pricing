import { useRef, useState } from 'react'
import { Icon } from '../../../components/icons'
import { Segmented } from '../../../components/ui/Segmented'
import { money } from '../../../lib/format'
import { discountLabel, type DiscountKind } from '../../../lib/quotes/discount'
import { parseMoneyInput } from '../../../lib/quotes/quickItems'

const KIND_OPTIONS = [
  { value: 'percent', label: '%' },
  { value: 'amount', label: 'R$' },
] as const

const PRESETS = [5, 10, 15]

type DocumentDiscountRowProps = {
  kind: DiscountKind | null
  value: number | null
  /** Quanto sai do subtotal (já limitado ao subtotal). */
  amount: number
  error?: string
  onChange: (kind: DiscountKind | null, value: number | null) => void
}

const toText = (value: number | null) =>
  value == null ? '' : value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })

/** Linha "Desconto" do resumo: tipo (% ou R$), valor e quanto sai do subtotal. */
export function DocumentDiscountRow({
  kind,
  value,
  amount,
  error,
  onChange,
}: DocumentDiscountRowProps) {
  const [text, setText] = useState(toText(value))
  const inputRef = useRef<HTMLInputElement>(null)

  if (kind == null) {
    return (
      <button
        type="button"
        onClick={() => {
          onChange('percent', null)
          setText('')
          requestAnimationFrame(() => inputRef.current?.focus())
        }}
        className="-my-1 flex items-center gap-1.5 self-start rounded-md py-1 text-[13px] font-semibold text-link hover:text-link-hover focus-visible:outline-2 focus-visible:outline-mint-dark"
      >
        <Icon name="plus" size={14} strokeWidth={2.4} />
        Adicionar desconto
      </button>
    )
  }

  function update(nextText: string) {
    setText(nextText)
    const parsed = parseMoneyInput(nextText)
    onChange(kind, Number.isNaN(parsed) ? null : parsed)
  }

  const label = value != null && value > 0 ? discountLabel({ kind, value }) : null

  return (
    <div className="flex flex-col gap-2 rounded-[10px] bg-mint-tint p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium text-ink">
          Desconto{label && kind === 'percent' ? ` (${label})` : ''}
        </span>
        <span className="flex items-center gap-1">
          <strong className="font-semibold text-link-hover">
            {amount > 0 ? `− ${money(amount)}` : money(0)}
          </strong>
          <button
            type="button"
            aria-label="Remover desconto"
            onClick={() => {
              setText('')
              onChange(null, null)
            }}
            className="flex size-7 items-center justify-center rounded-md text-muted hover:bg-white hover:text-ink focus-visible:outline-2 focus-visible:outline-mint-dark"
          >
            <Icon name="close" size={15} />
          </button>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Tipo de desconto"
          options={[...KIND_OPTIONS]}
          value={kind}
          onChange={(next) => onChange(next, value)}
          tone="light"
        />
        <div className="relative w-24">
          {kind === 'amount' ? (
            <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[13px] text-muted">
              R$
            </span>
          ) : null}
          <input
            ref={inputRef}
            aria-label="Valor do desconto"
            inputMode="decimal"
            value={text}
            onChange={(e) => update(e.target.value)}
            placeholder="0"
            aria-invalid={error ? true : undefined}
            className={`h-9 w-full rounded-lg border bg-white text-right text-sm text-ink outline-none focus:border-mint-dark ${
              kind === 'amount' ? 'pr-2.5 pl-8' : 'pr-7 pl-2.5'
            } ${error ? 'border-bad' : 'border-line-soft'}`}
          />
          {kind === 'percent' ? (
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[13px] text-muted">
              %
            </span>
          ) : null}
        </div>
        {kind === 'percent' ? (
          <div className="flex gap-1">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => update(String(preset))}
                aria-pressed={value === preset}
                className={`h-7 rounded-full px-2.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-mint-dark ${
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
      </div>
      {error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : null}
    </div>
  )
}
