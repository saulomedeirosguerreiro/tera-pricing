import type { ProductInput } from '../../lib/validation/products'

/** Conversão numérica fica no react-hook-form, não no Zod (ver comentário em productSchema). */
export const asNumber = (value: string) => (value === '' ? NaN : Number(value))
export const asNullableNumber = (value: string) => (value === '' ? null : Number(value))

export const emptyFilament: ProductInput['filaments'][number] = {
  color_hex: '#9AA3B5',
  model_grams: 0,
  support_grams: 0,
  purge_grams: 0,
  tower_grams: 0,
  price_per_kg: null,
}

export const MOBILE_INPUT = 'text-base sm:text-sm'
