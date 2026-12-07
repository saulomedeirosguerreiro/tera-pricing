import { describe, expect, it } from 'vitest'
import { initials, normalizeSearch } from './text'

describe('text helpers', () => {
  it('gera iniciais', () => {
    expect(initials('Loja Nerd Mania')).toBe('LM')
    expect(initials('tera')).toBe('TE')
    expect(initials('  ')).toBe('?')
  })
  it('normaliza para busca', () => {
    expect(normalizeSearch('Orçamento ÁGIL')).toBe('orcamento agil')
  })
})
