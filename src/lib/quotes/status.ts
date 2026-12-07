/** Situações de quotes.status (check constraint da migration 20261206000009) e seus rótulos. */
export const QUOTE_STATUSES = ['draft', 'sent', 'accepted', 'rejected', 'expired'] as const
export type QuoteStatus = (typeof QUOTE_STATUSES)[number]

export const QUOTE_STATUS_LABEL: Record<QuoteStatus, string> = {
  draft: 'Rascunho',
  sent: 'Enviado',
  accepted: 'Aceito',
  rejected: 'Rejeitado',
  expired: 'Expirado',
}

/** Caminho principal mostrado no stepper; rejected/expired são desfechos fora dele. */
export const QUOTE_STATUS_FLOW: QuoteStatus[] = ['draft', 'sent', 'accepted']
export const QUOTE_STATUS_OUTCOMES: QuoteStatus[] = ['rejected', 'expired']

export function isQuoteStatus(value: string): value is QuoteStatus {
  return (QUOTE_STATUSES as readonly string[]).includes(value)
}

export function quoteStatusLabel(value: string): string {
  return isQuoteStatus(value) ? QUOTE_STATUS_LABEL[value] : value
}

export function docTypeLabel(docType: string): string {
  return docType === 'order' ? 'Pedido' : 'Orçamento'
}
