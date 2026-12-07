/**
 * Situações de quotes.status (check constraint das migrations 20261206000009 e 20261207000024) e
 * seus rótulos. 'cancelled' é só de pedido: venda fechada e depois desfeita (≠ rejeitado).
 */
export const QUOTE_STATUSES = [
  'draft',
  'sent',
  'accepted',
  'rejected',
  'expired',
  'cancelled',
] as const
export type QuoteStatus = (typeof QUOTE_STATUSES)[number]

export const QUOTE_STATUS_LABEL: Record<QuoteStatus, string> = {
  draft: 'Rascunho',
  sent: 'Enviado',
  accepted: 'Aceito',
  rejected: 'Rejeitado',
  expired: 'Expirado',
  cancelled: 'Cancelado',
}

/** Caminho principal mostrado no stepper; rejected/expired/cancelled são desfechos fora dele. */
export const QUOTE_STATUS_FLOW: QuoteStatus[] = ['draft', 'sent', 'accepted']
export const QUOTE_STATUS_OUTCOMES: QuoteStatus[] = ['rejected', 'expired', 'cancelled']

export function isQuoteStatus(value: string): value is QuoteStatus {
  return (QUOTE_STATUSES as readonly string[]).includes(value)
}

export function quoteStatusLabel(value: string): string {
  return isQuoteStatus(value) ? QUOTE_STATUS_LABEL[value] : value
}

export function docTypeLabel(docType: string): string {
  return docType === 'order' ? 'Pedido' : 'Orçamento'
}
