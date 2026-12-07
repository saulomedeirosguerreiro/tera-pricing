import { describe, expect, it } from 'vitest'
import { docTypeLabel, isQuoteStatus, quoteStatusLabel } from './status'

describe('quote status', () => {
  it('rotula as situações do banco em pt-BR', () => {
    expect(quoteStatusLabel('draft')).toBe('Rascunho')
    expect(quoteStatusLabel('accepted')).toBe('Aceito')
    expect(quoteStatusLabel('expired')).toBe('Expirado')
  })
  it('devolve o valor cru para situações desconhecidas', () => {
    expect(isQuoteStatus('in_production')).toBe(false)
    expect(quoteStatusLabel('in_production')).toBe('in_production')
  })
  it('rotula o tipo de documento', () => {
    expect(docTypeLabel('order')).toBe('Pedido')
    expect(docTypeLabel('quote')).toBe('Orçamento')
  })
})
