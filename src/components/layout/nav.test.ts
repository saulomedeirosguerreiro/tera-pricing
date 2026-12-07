import { describe, expect, it } from 'vitest'
import { canSeeCosts, displayNameFromEmail, sectionFor } from './nav'

describe('nav helpers', () => {
  it('acha a seção pelo prefixo do caminho', () => {
    expect(sectionFor('/').label).toBe('Painel')
    expect(sectionFor('/quotes/abc').label).toBe('Orçamentos')
    expect(sectionFor('/products/new').label).toBe('Produtos')
  })
  it('monta um nome legível a partir do e-mail', () => {
    expect(displayNameFromEmail('ana.souza@empresa.com')).toBe('Ana Souza')
    expect(displayNameFromEmail(undefined)).toBe('Você')
  })
  it('só owner e admin veem custos', () => {
    expect(canSeeCosts('owner')).toBe(true)
    expect(canSeeCosts('admin')).toBe(true)
    expect(canSeeCosts('operator')).toBe(false)
  })
})
