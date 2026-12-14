import { describe, expect, it } from 'vitest'
import { tourStepsFor, tourTarget } from './steps'

const ids = (role: 'owner' | 'admin' | 'operator', layout: 'desktop' | 'mobile') =>
  tourStepsFor(role, layout).map((step) => step.id)

describe('tourStepsFor', () => {
  it('gestores veem o financeiro; o operador não', () => {
    expect(ids('owner', 'desktop')).toContain('finance')
    expect(ids('admin', 'mobile')).toContain('finance')
    expect(ids('operator', 'desktop')).not.toContain('finance')
    expect(ids('operator', 'mobile')).not.toContain('finance')
  })

  it('o desktop aponta para o menu lateral; o celular, para a barra de abas', () => {
    const desktop = tourStepsFor('owner', 'desktop').map((step) => step.target)
    const mobile = tourStepsFor('owner', 'mobile').map((step) => step.target)
    expect(desktop).toContain('sidebar')
    expect(desktop).not.toContain('tabbar')
    expect(mobile).toContain('tabbar')
    expect(mobile).not.toContain('sidebar')
  })

  it('cada roteiro começa no painel e não repete passos', () => {
    for (const layout of ['desktop', 'mobile'] as const) {
      const steps = tourStepsFor('owner', layout)
      expect(steps[0].route).toBe('/')
      expect(new Set(steps.map((step) => step.id)).size).toBe(steps.length)
    }
  })
})

describe('tourTarget', () => {
  it('monta o seletor do atributo data-tour', () => {
    expect(tourTarget('sidebar')).toBe('[data-tour="sidebar"]')
  })
})
