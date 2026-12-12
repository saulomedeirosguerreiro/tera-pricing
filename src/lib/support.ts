/** Atendimento do Tera: um número só, usado no app, no login e nos documentos legais. */
export const SUPPORT_WHATSAPP = '5585991041549'
export const SUPPORT_LABEL = '(85) 99104-1549'

/** Link do WhatsApp do atendimento, com uma mensagem já escrita quando faz sentido. */
export function supportWhatsappUrl(message?: string) {
  const base = `https://wa.me/${SUPPORT_WHATSAPP}`
  return message ? `${base}?text=${encodeURIComponent(message)}` : base
}
