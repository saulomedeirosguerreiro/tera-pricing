import type { FreightMode } from './totals'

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

/** O texto padrão da empresa fala de frete ("Retirada ou frete a combinar")? */
function isFreightDefault(terms: string, defaultTerms: string): boolean {
  const text = terms.trim()
  return text !== '' && text === defaultTerms.trim() && /frete/i.test(text)
}

/**
 * Texto de entrega depois de trocar o frete na tela. Com frete grátis ou com valor, o texto padrão
 * da empresa que fala de frete ("... frete a combinar") é limpo, para não contradizer; voltando
 * para "a combinar" com o campo vazio, o padrão volta. Texto escrito à mão nunca é apagado.
 */
export function deliveryTermsForFreight(
  terms: string,
  mode: FreightMode,
  defaultTerms: string,
): string {
  if (mode === 'tbd') return terms.trim() === '' ? defaultTerms : terms
  return isFreightDefault(terms, defaultTerms) ? '' : terms
}

/**
 * Texto de entrega que o documento mostra. Mesma proteção de deliveryTermsForFreight, para
 * documentos salvos antes de o frete ser definido: com frete grátis ou com valor, o padrão
 * "frete a combinar" não aparece.
 */
export function deliveryDetails(terms: string, mode: FreightMode, defaultTerms: string): string {
  if (mode !== 'tbd' && isFreightDefault(terms, defaultTerms)) return ''
  return terms.trim()
}
