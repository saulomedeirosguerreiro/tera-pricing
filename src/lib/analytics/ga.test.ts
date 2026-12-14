import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const ga = vi.hoisted(() => ({
  initialize: vi.fn<(id: string) => void>(),
  event: vi.fn<(name: string, params: object) => void>(),
  gtag: vi.fn<(...args: unknown[]) => void>(),
}))
vi.mock('react-ga4', () => ({ default: ga }))

import { initAnalytics, resetAnalyticsForTests, setUserProps, track } from './ga'

beforeEach(() => {
  vi.clearAllMocks()
  resetAnalyticsForTests()
})

describe('initAnalytics', () => {
  it('não carrega o GA sem ID de métricas', () => {
    expect(initAnalytics('')).toBe(false)
    expect(initAnalytics('   ')).toBe(false)
    expect(ga.initialize).not.toHaveBeenCalled()
  })

  it('inicializa uma única vez com o ID informado', () => {
    expect(initAnalytics(' G-TC01WK7Z10 ')).toBe(true)
    expect(initAnalytics('G-TC01WK7Z10')).toBe(false)
    expect(ga.initialize).toHaveBeenCalledTimes(1)
    expect(ga.initialize).toHaveBeenCalledWith('G-TC01WK7Z10')
  })
})

describe('track', () => {
  it('sem GA (local, previews) não envia nada', () => {
    track('quote_created', { mode: 'full', doc_type: 'quote' })
    expect(ga.event).not.toHaveBeenCalled()
  })

  it('com GA, repassa o evento e os parâmetros', () => {
    initAnalytics('G-X')
    track('quote_pdf_downloaded', { from: 'editor' })
    track('org_created')
    expect(ga.event).toHaveBeenCalledWith('quote_pdf_downloaded', { from: 'editor' })
    expect(ga.event).toHaveBeenCalledWith('org_created', {})
  })

  it('um erro do GA nunca chega ao produto', () => {
    initAnalytics('G-X')
    ga.event.mockImplementationOnce(() => {
      throw new Error('bloqueado')
    })
    expect(() => track('sale_created')).not.toThrow()
  })
})

describe('setUserProps', () => {
  it('envia papel e fase da assinatura só quando mudam', () => {
    initAnalytics('G-X')
    setUserProps({ user_role: 'owner', plan_status: 'trialing' })
    setUserProps({ user_role: 'owner', plan_status: 'trialing' })
    setUserProps({ user_role: 'owner', plan_status: 'active' })
    expect(ga.gtag).toHaveBeenCalledTimes(2)
    expect(ga.gtag).toHaveBeenLastCalledWith('set', 'user_properties', {
      user_role: 'owner',
      plan_status: 'active',
    })
  })
})

describe('catálogo de eventos (privacidade)', () => {
  const source = readFileSync('src/lib/analytics/ga.ts', 'utf8')
  const catalog = source.slice(
    source.indexOf('export type AnalyticsEvents'),
    source.indexOf('export type AnalyticsEvent ='),
  )
  const events = [...catalog.matchAll(/^ {2}(\w+): (.+)$/gm)].map(([, name, params]) => ({
    name,
    params,
  }))

  it('valor em R$ só na assinatura do Tera', () => {
    const withValue = events.filter((e) => /\bvalue\b/.test(e.params)).map((e) => e.name)
    expect(withValue).toEqual(['begin_checkout', 'purchase'])
  })

  it('nenhum identificador, nome, e-mail ou texto digitado', () => {
    for (const e of events) {
      expect(e.params, e.name).not.toMatch(/\b(\w*_id|id|email|name|phone|search_term|term)\??:/)
    }
  })
})
