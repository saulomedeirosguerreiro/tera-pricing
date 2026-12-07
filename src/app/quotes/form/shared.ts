export const asNumber = (value: string) => (value === '' ? NaN : Number(value))
// O react-hook-form também passa o valor padrão (null) por setValueAs: null não pode virar 0 —
// senão "Valor da hora" vazio (usa o padrão) reprova em "maior que zero" e o Salvar não faz nada.
export const asNullableNumber = (value: string | null) =>
  value === '' || value == null ? null : Number(value)

/** Entradas de formulário: 16px no mobile evita o zoom automático do iOS. */
export const MOBILE_INPUT = 'max-sm:!h-11 max-sm:text-base'
