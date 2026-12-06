/**
 * quotes.payment_methods is an open text[] (see supabase/migrations/20261206000019): 5 known
 * presets plus any free-form custom label the user types in the form. This module is the single
 * place that knows the preset keys/labels/icon mapping, shared by the form's badge toggler
 * (src/app/quotes/QuoteFormPage.tsx) and the PDF (src/app/quotes/QuoteDocument.tsx) — each still
 * renders its own icon markup (DOM `<svg>` vs. react-pdf `<Svg>` are different renderers), but
 * neither hardcodes which key means what.
 */

export type PaymentMethodKey = 'pix' | 'boleto' | 'bank_transfer' | 'credit_card' | 'debit_card'

export const PAYMENT_METHOD_PRESETS: { key: PaymentMethodKey; label: string }[] = [
  { key: 'pix', label: 'Pix' },
  { key: 'boleto', label: 'Boleto' },
  { key: 'bank_transfer', label: 'Transferência' },
  { key: 'credit_card', label: 'Crédito' },
  { key: 'debit_card', label: 'Débito' },
]

/** New quotes start with these three active — matches the column's DB default. */
export const DEFAULT_PAYMENT_METHODS: string[] = ['pix', 'boleto', 'bank_transfer']

const PRESET_LABELS: Record<string, string> = Object.fromEntries(
  PAYMENT_METHOD_PRESETS.map((preset) => [preset.key, preset.label]),
)

/** Known preset keys get their pt-BR label; anything else is a custom method, shown as typed. */
export function paymentMethodLabel(value: string): string {
  return PRESET_LABELS[value] ?? value
}

export type PaymentMethodIconKind = 'pix' | 'boleto' | 'bank_transfer' | 'card' | 'custom'

export function paymentMethodIconKind(value: string): PaymentMethodIconKind {
  switch (value) {
    case 'pix':
      return 'pix'
    case 'boleto':
      return 'boleto'
    case 'bank_transfer':
      return 'bank_transfer'
    case 'credit_card':
    case 'debit_card':
      return 'card'
    default:
      return 'custom'
  }
}

export function togglePaymentMethod(methods: string[], key: string): string[] {
  return methods.includes(key) ? methods.filter((m) => m !== key) : [...methods, key]
}

/** Trims and de-dupes; returns null (instead of adding) when the label is empty or already present. */
export function addCustomPaymentMethod(methods: string[], label: string): string[] | null {
  const trimmed = label.trim()
  if (!trimmed || methods.includes(trimmed)) return null
  return [...methods, trimmed]
}

export function removePaymentMethod(methods: string[], value: string): string[] {
  return methods.filter((m) => m !== value)
}
