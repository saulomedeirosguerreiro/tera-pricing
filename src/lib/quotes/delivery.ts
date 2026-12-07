/** Rótulo que abre o texto do prazo (o PDF o mostra em negrito). */
export const DELIVERY_PREFIX = 'Prazo de entrega:'

/**
 * Texto do prazo de entrega mostrado ao cliente. null quando não há prazo (nada é exibido, nem o
 * rótulo). Nada é calculado: X é exatamente o número digitado.
 */
export function deliveryText(days: number | null | undefined, hasArtwork: boolean): string | null {
  if (days == null || !Number.isInteger(days) || days <= 0) return null
  const period = days === 1 ? '1 dia útil' : `${days} dias úteis`
  return hasArtwork
    ? `${DELIVERY_PREFIX} ${period} após a aprovação da arte e a confirmação do pagamento. O tempo de criação e aprovação da arte não está incluído neste prazo.`
    : `${DELIVERY_PREFIX} ${period} após a confirmação do pagamento.`
}
