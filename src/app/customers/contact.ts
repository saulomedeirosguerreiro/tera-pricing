const PHONE_SHAPE = /^[\d\s()+.-]+$/
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Dígitos do contato se ele parecer um telefone BR (10–13 dígitos); senão null. */
export function phoneDigits(contact: string | null | undefined): string | null {
  const text = contact?.trim()
  if (!text || !PHONE_SHAPE.test(text)) return null
  const digits = text.replace(/\D/g, '')
  return digits.length >= 10 && digits.length <= 13 ? digits : null
}

export function whatsappUrl(digits: string): string {
  const withCountry = digits.length <= 11 ? `55${digits}` : digits
  return `https://wa.me/${withCountry}`
}

export function telUrl(digits: string): string {
  return `tel:+${digits.length <= 11 ? `55${digits}` : digits}`
}

export function emailOf(contact: string | null | undefined): string | null {
  const text = contact?.trim()
  return text && EMAIL_SHAPE.test(text) ? text : null
}
