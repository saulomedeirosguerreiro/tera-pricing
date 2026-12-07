import { money } from '../format'
import { paymentMethodLabel } from './paymentMethods'

export type WhatsappMessageInput = {
  orgName: string
  docLabel: string
  number: string
  clientName: string
  /** listTotal/discount: só para itens com desconto (preço original riscado + o desconto). */
  items: { name: string; quantity: number; total: number; listTotal?: number; discount?: string }[]
  /** Desconto do documento: rótulo ("10%" ou "R$ 20,00") e quanto saiu do subtotal. */
  discount?: { label: string; amount: number } | null
  total: number
  validityDays: number
  paymentMethods: string[]
}

/** Texto de envio do documento, em pt-BR, pronto para colar na conversa. */
export function buildWhatsappMessage(input: WhatsappMessageInput): string {
  const lines = [
    `Olá, ${input.clientName}! Segue o ${input.docLabel} Nº ${input.number} da ${input.orgName}.`,
    '',
    ...input.items.map((item) => {
      const price =
        item.discount && item.listTotal != null && item.listTotal > item.total
          ? `~${money(item.listTotal)}~ ${money(item.total)} (−${item.discount})`
          : money(item.total)
      return `• ${item.name} — ${item.quantity} un — ${price}`
    }),
    '',
  ]
  if (input.discount && input.discount.amount > 0) {
    lines.push(`Desconto (${input.discount.label}): −${money(input.discount.amount)}`)
  }
  lines.push(`*Total: ${money(input.total)}*`)
  if (input.validityDays > 0) lines.push(`Validade: ${input.validityDays} dias`)
  if (input.paymentMethods.length > 0) {
    lines.push(`Pagamento: ${input.paymentMethods.map(paymentMethodLabel).join(', ')}`)
  }
  lines.push('', 'O PDF segue em anexo. Qualquer dúvida, é só chamar!')
  return lines.join('\n')
}

/** Telefone brasileiro com DDD (10–11 dígitos) ganha o 55; 12–13 dígitos com 55 valem como estão. */
export function whatsappPhone(contact: string): string | null {
  const digits = contact.replace(/\D/g, '')
  if (digits.length >= 10 && digits.length <= 11) return `55${digits}`
  if (digits.length >= 12 && digits.length <= 13 && digits.startsWith('55')) return digits
  return null
}

/** wa.me com o número do contato; sem telefone válido abre o seletor de conversa do WhatsApp. */
export function whatsappUrl(contact: string, message: string): string {
  const phone = whatsappPhone(contact)
  const text = encodeURIComponent(message)
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`
}
