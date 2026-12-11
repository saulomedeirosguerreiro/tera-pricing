import { useState } from 'react'
import { Icon } from '../../../components/icons'
import { AnimatedChip, AnimatedList } from '../../../components/motion/AnimatedList'
import {
  PAYMENT_METHOD_PRESETS,
  addCustomPaymentMethod,
  removePaymentMethod,
  togglePaymentMethod,
} from '../../../lib/quotes/paymentMethods'

const BADGE_BASE =
  'inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark'
const BADGE_ON = 'bg-mint-soft text-link-hover ring-1 ring-mint-dark/40'
const BADGE_OFF = 'bg-divider text-muted hover:text-ink'

/** Badges (não checkboxes): clique alterna um preset; "Outra forma" vira badge removível.
 * O PDF mostra exatamente o que está marcado aqui. */
export function PaymentMethodsField({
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
    if (!next) return
    onChange(next)
    setCustomLabel('')
  }

  return (
    <div role="group" aria-label="Formas de pagamento aceitas" className="flex flex-col gap-2">
      <p className="text-[13px] font-medium text-label">Formas de pagamento aceitas</p>
      <div className="flex flex-wrap gap-2">
        {PAYMENT_METHOD_PRESETS.map((preset) => {
          const active = value.includes(preset.key)
          return (
            <button
              key={preset.key}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(togglePaymentMethod(value, preset.key))}
              className={`${BADGE_BASE} ${active ? BADGE_ON : BADGE_OFF}`}
            >
              {active ? <Icon name="check" size={13} strokeWidth={2.4} /> : null}
              {preset.label}
            </button>
          )
        })}
        <AnimatedList mode="popLayout">
          {customMethods.map((method) => (
            <AnimatedChip as="span" key={method} className={`${BADGE_BASE} ${BADGE_ON} pr-1`}>
              {method}
              <button
                type="button"
                onClick={() => onChange(removePaymentMethod(value, method))}
                aria-label={`Remover ${method}`}
                className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-mint-dark"
              >
                <Icon name="close" size={13} strokeWidth={2.4} />
              </button>
            </AnimatedChip>
          ))}
        </AnimatedList>
      </div>
      <div className="flex items-center gap-2">
        <input
          aria-label="Outra forma de pagamento"
          className="h-10 w-full max-w-[240px] rounded-[9px] border border-line bg-white px-3 text-base text-ink outline-none placeholder:text-[#8a93a5] focus:border-mint-dark focus:ring-[3px] focus:ring-mint/35 sm:text-sm"
          placeholder="Outra forma de pagamento"
          value={customLabel}
          onChange={(e) => setCustomLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            handleAddCustom()
          }}
        />
        <button
          type="button"
          onClick={handleAddCustom}
          className="min-h-11 rounded px-1 text-[13px] font-semibold text-link hover:text-link-hover focus-visible:outline-2 focus-visible:outline-mint-dark sm:min-h-9"
        >
          + adicionar
        </button>
      </div>
    </div>
  )
}
