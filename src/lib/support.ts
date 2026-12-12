/** Atendimento do Tera: um número só, usado no app, no login e nos documentos legais. */
export const SUPPORT_WHATSAPP = '5585991041549'
export const SUPPORT_LABEL = '(85) 99104-1549'
export const SUPPORT_MESSAGE = 'Olá! Preciso de ajuda com o Tera Pricing.'

/** Link do WhatsApp do atendimento, já com a mensagem escrita para quem for falar com a gente. */
export function supportWhatsappUrl(message: string = SUPPORT_MESSAGE) {
  return `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(message)}`
}
