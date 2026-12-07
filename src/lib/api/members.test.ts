import { afterEach, describe, expect, it } from 'vitest'
import {
  emailShareUrl,
  forgetInvite,
  inviteExpiryLabel,
  inviteMessage,
  pendingInvite,
  rememberInvite,
  whatsappShareUrl,
} from './members'

describe('mensagem e links do convite', () => {
  const message = inviteMessage('Tera 3D', 'https://app.test/invite/abc')

  it('mensagem com empresa, link e validade', () => {
    expect(message).toBe(
      'Você foi convidado para a Tera 3D na Tera Pricing. Acesse: https://app.test/invite/abc (válido por 72 horas)',
    )
  })

  it('WhatsApp leva a mensagem codificada', () => {
    const url = whatsappShareUrl(message)
    expect(url.startsWith('https://wa.me/?text=')).toBe(true)
    expect(decodeURIComponent(url.split('text=')[1])).toBe(message)
  })

  it('e-mail vai para o convidado, com assunto e corpo', () => {
    const url = new URL(emailShareUrl('ana@x.com', 'Tera 3D', message))
    expect(url.protocol).toBe('mailto:')
    expect(url.pathname).toBe('ana@x.com')
    expect(url.searchParams.get('subject')).toBe('Convite para a Tera 3D na Tera Pricing')
    expect(url.searchParams.get('body')).toBe(message)
  })
})

describe('inviteExpiryLabel', () => {
  const now = new Date('2026-12-07T12:00:00Z')
  it('dias, horas e vencido', () => {
    expect(inviteExpiryLabel('2026-12-10T12:00:00Z', now)).toBe('Vence em 3 dias')
    expect(inviteExpiryLabel('2026-12-08T13:00:00Z', now)).toBe('Vence em 1 dia')
    expect(inviteExpiryLabel('2026-12-07T17:30:00Z', now)).toBe('Vence em 5 horas')
    expect(inviteExpiryLabel('2026-12-07T12:20:00Z', now)).toBe('Vence em 1 hora')
    expect(inviteExpiryLabel('2026-12-07T11:00:00Z', now)).toBe('Vencido')
  })
})

describe('convite guardado no navegador', () => {
  afterEach(() => forgetInvite())
  it('guarda, lê e esquece', () => {
    expect(pendingInvite()).toBeNull()
    rememberInvite('tok')
    expect(pendingInvite()).toBe('tok')
    forgetInvite()
    expect(pendingInvite()).toBeNull()
  })
})
