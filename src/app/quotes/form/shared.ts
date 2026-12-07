export const asNumber = (value: string) => (value === '' ? NaN : Number(value))
export const asNullableNumber = (value: string) => (value === '' ? null : Number(value))

/** Entradas de formulário: 16px no mobile evita o zoom automático do iOS. */
export const MOBILE_INPUT = 'max-sm:!h-11 max-sm:text-base'
