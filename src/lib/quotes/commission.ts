/**
 * Comissão do vendedor: % da venda (5–10, padrão da organização 7%) sobre o total do documento já
 * com os descontos (itens + modelagem − desconto). Sem vendedor não há comissão. Calculada no
 * cliente, como os outros totais; o banco guarda só quotes.seller_id e quotes.commission_rate.
 */
export const COMMISSION_MIN = 5
export const COMMISSION_MAX = 10
export const COMMISSION_DEFAULT = 7

export function commissionAmount(total: number, rate: number | null | undefined): number {
  if (rate == null || !Number.isFinite(rate) || total <= 0) return 0
  return Math.round(total * rate) / 100
}

export function commissionRateLabel(rate: number): string {
  return `${rate.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`
}
