import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Icon } from '../../../components/icons'
import { inputClass } from '../../../components/TextField'
import type { Product } from '../../../lib/api/products'
import { publicAssetUrl } from '../../../lib/api/organizations'
import { calculateQuoteTiers } from '../../../lib/api/pricing'
import { daysLabel, money } from '../../../lib/format'
import { productKind } from '../../../lib/validation/products'

type QuantityStepProps = {
  product: Product
  tierList: number[]
  quantity: number
  onQuantity: (value: number) => void
  onChangeProduct: () => void
  error?: string | null
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return debounced
}

/** Produto escolhido + quantidade (atalhos pelas faixas da empresa) + prévia do preço calculado. */
export function QuantityStep({
  product,
  tierList,
  quantity,
  onQuantity,
  onChangeProduct,
  error,
}: QuantityStepProps) {
  const [text, setText] = useState(String(quantity))
  const valid = Number.isFinite(quantity) && quantity > 0
  const previewQty = useDebounced(quantity, 250)
  const chips = [...new Set([1, ...tierList])].sort((a, b) => a - b)
  // Acessório/embalagem: preço fixo, sem produção — a prévia não tem prazo.
  const isAccessory = productKind(product.kind) === 'accessory'

  const preview = useQuery({
    queryKey: ['quote-tiers', product.id, [previewQty]],
    queryFn: () => calculateQuoteTiers(product.id, [previewQty]),
    enabled: Number.isFinite(previewQty) && previewQty > 0,
    select: (rows) => rows[0],
  })
  const row = preview.data
  const stale = previewQty !== quantity

  function setQty(value: number) {
    setText(String(value))
    onQuantity(value)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3 rounded-xl border border-line-soft p-3">
        <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-ice text-muted">
          {product.image_path ? (
            <img
              src={publicAssetUrl(product.image_path)}
              alt=""
              className="size-full object-cover"
            />
          ) : (
            <Icon name="box" size={22} />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted">Produto</span>
          <strong className="block truncate text-[15px] text-ink">{product.name}</strong>
        </span>
        <button
          type="button"
          onClick={onChangeProduct}
          className="inline-flex min-h-11 items-center rounded-lg px-2 text-[13px] font-semibold text-link hover:text-link-hover focus-visible:outline-2 focus-visible:outline-mint-dark lg:min-h-9"
        >
          Trocar
        </button>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[13px] font-medium text-label">Quantidade</legend>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Atalhos de quantidade">
          {chips.map((value) => {
            const selected = value === quantity
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => setQty(value)}
                className={`min-h-11 min-w-14 rounded-full border px-3.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark lg:min-h-9 ${selected ? 'border-ink bg-ink text-white' : 'border-line-soft bg-white text-ink hover:border-dash hover:bg-subtle'}`}
              >
                {value} un
              </button>
            )
          })}
        </div>
        <label className="mt-1 flex items-center gap-2 text-[13px] text-muted">
          Outra quantidade
          <input
            type="number"
            inputMode="numeric"
            min={1}
            step="1"
            aria-label="Quantidade"
            aria-invalid={!valid || undefined}
            className={`${inputClass} !h-11 !w-28 text-base sm:!h-10 sm:text-sm`}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              onQuantity(e.target.value === '' ? NaN : Number(e.target.value))
            }}
          />
          <span>un</span>
        </label>
      </fieldset>

      <div
        className={`rounded-xl bg-subtle p-4 transition-opacity ${stale || preview.isFetching ? 'opacity-60' : ''}`}
        aria-live="polite"
      >
        {!valid ? (
          <p className="text-sm text-bad">Informe uma quantidade maior que zero.</p>
        ) : preview.isError ? (
          <p className="text-sm text-muted">Não foi possível calcular a prévia agora.</p>
        ) : row?.errors.length ? (
          <p className="text-sm text-bad">{row.errors[0]}</p>
        ) : (
          <dl className={`grid gap-3 ${isAccessory ? 'grid-cols-2' : 'grid-cols-3'}`}>
            <PreviewValue label="Preço un." value={row ? money(row.price) : '…'} />
            {isAccessory ? null : (
              <PreviewValue label="Prazo" value={row ? daysLabel(row.days, row.hours) : '…'} />
            )}
            <PreviewValue label="Total" value={row ? money(row.total) : '…'} strong />
          </dl>
        )}
        {row?.warnings.length ? (
          <p className="mt-2 flex items-start gap-1.5 text-xs text-warn-dark">
            <Icon name="alert" size={14} className="mt-px shrink-0" />
            {row.warnings[0]}
          </p>
        ) : null}
        <p className="mt-2 text-xs text-muted">
          {isAccessory
            ? 'Preço de venda do acessório; você pode ajustar o total ou marcar como brinde na tabela depois.'
            : 'Valor sugerido pelo cálculo; você pode ajustar o total na tabela depois.'}
        </p>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function PreviewValue({
  label,
  value,
  strong,
}: {
  label: string
  value: string
  strong?: boolean
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd
        className={`truncate ${strong ? 'text-[17px] font-bold text-ink' : 'text-[15px] font-semibold text-ink'}`}
      >
        {value}
      </dd>
    </div>
  )
}
