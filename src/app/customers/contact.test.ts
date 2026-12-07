import { describe, expect, it } from 'vitest'
import { emailOf, phoneDigits, telUrl, whatsappUrl } from './contact'

describe('contact helpers', () => {
  it('reconhece telefones BR e ignora texto livre', () => {
    expect(phoneDigits('(11) 98765-4321')).toBe('11987654321')
    expect(phoneDigits('Marina Costa')).toBeNull()
    expect(phoneDigits('12345')).toBeNull()
    expect(phoneDigits(null)).toBeNull()
  })

  it('monta links com DDI 55 quando falta', () => {
    expect(whatsappUrl('11987654321')).toBe('https://wa.me/5511987654321')
    expect(whatsappUrl('5511987654321')).toBe('https://wa.me/5511987654321')
    expect(telUrl('1133334444')).toBe('tel:+551133334444')
  })

  it('reconhece e-mail', () => {
    expect(emailOf(' a@b.com ')).toBe('a@b.com')
    expect(emailOf('(11) 98765-4321')).toBeNull()
  })
})
