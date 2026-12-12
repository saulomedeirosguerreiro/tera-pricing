import { describe, expect, it } from 'vitest'
import { SUPPORT_LABEL, SUPPORT_WHATSAPP, supportWhatsappUrl } from './support'

describe('atendimento', () => {
  it('monta o link do WhatsApp com e sem mensagem', () => {
    expect(supportWhatsappUrl()).toBe('https://wa.me/5585991041549')
    expect(supportWhatsappUrl('Olá, tudo bem?')).toBe(
      'https://wa.me/5585991041549?text=Ol%C3%A1%2C%20tudo%20bem%3F',
    )
  })

  it('o número exibido é o mesmo que o do link', () => {
    expect(SUPPORT_WHATSAPP).toBe(`55${SUPPORT_LABEL.replace(/\D/g, '')}`)
  })
})
