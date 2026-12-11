import { describe, expect, it } from 'vitest'
import {
  canSeeCosts,
  displayNameFromEmail,
  mobileTabsFor,
  navGroupsFor,
  navItemsFor,
  sectionFor,
} from './nav'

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
  it('operador não vê Vendas nem Financeiro no menu', () => {
    const labels = navItemsFor('operator').map((item) => item.label)
    expect(labels).not.toContain('Vendas')
    expect(labels).not.toContain('Financeiro')
    expect(navItemsFor('admin').map((item) => item.label)).toContain('Financeiro')
  })
  it('agrupa o menu em seções e esconde a seção vazia', () => {
    expect(navGroupsFor('owner').map((group) => group.label)).toEqual([
      null,
      'Vendas',
      'Financeiro',
      'Cadastros',
      'Ajustes',
    ])
    expect(navGroupsFor('owner')[1].items.map((item) => item.label)).toEqual([
      'Orçamentos',
      'Vendas',
      'Comissões',
    ])
    expect(navGroupsFor('operator').map((group) => group.label)).toEqual([
      null,
      'Vendas',
      'Cadastros',
      'Ajustes',
    ])
  })
  it('barra inferior: Financeiro para quem gerencia, Clientes para o operador', () => {
    expect(mobileTabsFor('owner').left.map((tab) => tab.label)).toEqual(['Início', 'Orçamentos'])
    expect(mobileTabsFor('owner').right.map((tab) => tab.label)).toEqual(['Financeiro'])
    expect(mobileTabsFor('operator').right.map((tab) => tab.label)).toEqual(['Clientes'])
  })
  it('só owner e admin veem custos', () => {
    expect(canSeeCosts('owner')).toBe(true)
    expect(canSeeCosts('admin')).toBe(true)
    expect(canSeeCosts('operator')).toBe(false)
  })
})
