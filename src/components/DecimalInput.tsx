import { forwardRef, useState, type InputHTMLAttributes } from 'react'
import { decimalText, parseMoneyInput } from '../lib/format'
import { inputClass } from './TextField'

export type DecimalInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'defaultValue' | 'onChange' | 'type'
> & {
  value: number | null
  onValueChange: (value: number | null) => void
  /** Casas fixas ao sair do campo. */
  decimals?: number
  /** O que um campo vazio grava — e qual valor é exibido como vazio. */
  emptyValue?: number | null
}

/** Campo numérico pt-BR: aceita vírgula, ponto e milhar ao digitar, formata ao sair.
 * Nunca usa type="number", que em pt-BR descarta a vírgula e muda de valor com a roda do mouse. */
export const DecimalInput = forwardRef<HTMLInputElement, DecimalInputProps>(function DecimalInput(
  {
    value,
    onValueChange,
    decimals = 2,
    emptyValue = null,
    className = '',
    onFocus,
    onBlur,
    ...rest
  },
  ref,
) {
  const toDraft = (n: number | null) =>
    n == null || n === emptyValue ? '' : decimalText(n, decimals)

  const [focused, setFocused] = useState(false)
  const [draft, setDraft] = useState(() => toDraft(value))
  const [prev, setPrev] = useState(value)
  // Ressincroniza com mudanças externas (reset, reindexação do field array) sem atropelar
  // o que está sendo digitado.
  if (value !== prev) {
    setPrev(value)
    if (!focused) setDraft(toDraft(value))
  }

  return (
    <input
      ref={ref}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      className={`${inputClass} ${className}`}
      value={draft}
      onChange={(e) => {
        const text = e.target.value
        setDraft(text)
        if (text.trim() === '') {
          onValueChange(emptyValue)
          return
        }
        const parsed = parseMoneyInput(text)
        if (Number.isFinite(parsed)) onValueChange(parsed)
      }}
      onFocus={(e) => {
        setFocused(true)
        onFocus?.(e)
      }}
      onBlur={(e) => {
        setFocused(false)
        setDraft(toDraft(value))
        onBlur?.(e)
      }}
      {...rest}
    />
  )
})
