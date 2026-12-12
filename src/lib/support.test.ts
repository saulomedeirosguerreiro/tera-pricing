import { describe, expect, it } from 'vitest'
import { SUPPORT_LABEL, SUPPORT_MESSAGE, SUPPORT_WHATSAPP, supportWhatsappUrl } from './support'

describe('atendimento', () => {
  it('monta o link do WhatsApp com a mensagem padrão ou com outra', () => {
    expect(SUPPORT_MESSAGE).toContain('Tera Pricing')
    expect(supportWhatsappUrl()).toBe(
      `https://wa.me/5585991041549?text=${encodeURIComponent(SUPPORT_MESSAGE)}`,
    )
    expect(supportWhatsappUrl('Olá, tudo bem?')).toBe(
      'https://wa.me/5585991041549?text=Ol%C3%A1%2C%20tudo%20bem%3F',
    )
  })

  it('o número exibido é o mesmo que o do link', () => {
    expect(SUPPORT_WHATSAPP).toBe(`55${SUPPORT_LABEL.replace(/\D/g, '')}`)
  })
})
