import { beforeEach, describe, expect, it, vi } from 'vitest'

const { initialize } = vi.hoisted(() => ({ initialize: vi.fn<(id: string) => void>() }))
vi.mock('react-ga4', () => ({ default: { initialize } }))

import { initAnalytics, resetAnalyticsForTests } from './ga'

describe('initAnalytics', () => {
  beforeEach(() => {
    initialize.mockClear()
    resetAnalyticsForTests()
  })

  it('não carrega o GA sem ID de métricas', () => {
    expect(initAnalytics('')).toBe(false)
    expect(initAnalytics('   ')).toBe(false)
    expect(initialize).not.toHaveBeenCalled()
  })

  it('inicializa uma única vez com o ID informado', () => {
    expect(initAnalytics(' G-TC01WK7Z10 ')).toBe(true)
    expect(initAnalytics('G-TC01WK7Z10')).toBe(false)
    expect(initialize).toHaveBeenCalledTimes(1)
    expect(initialize).toHaveBeenCalledWith('G-TC01WK7Z10')
  })
})
