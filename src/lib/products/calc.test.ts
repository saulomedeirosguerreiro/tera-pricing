import { describe, expect, it } from 'vitest'
import { buildPartSegments } from './calc'

const parts = {
  material: 3,
  waste: 1,
  energy: 1,
  machine: 1,
  labor: 2,
  packaging: 0.5,
  failure: 0.5,
  taxes: 2,
  guard: 0,
  profit: 5,
}

describe('buildPartSegments', () => {
  it('agrupa as partes e omite grupos zerados', () => {
    const segments = buildPartSegments(parts)
    expect(segments.map((s) => s.label)).toEqual([
      'Filamento',
      'Energia + máquina',
      'Mão de obra',
      'Embalagem + falhas',
      'Impostos e taxas',
      'Lucro',
    ])
    expect(segments[0].value).toBe(4)
  })
  it('as frações somam 1', () => {
    const total = buildPartSegments(parts).reduce((sum, s) => sum + s.fraction, 0)
    expect(total).toBeCloseTo(1)
  })
})
