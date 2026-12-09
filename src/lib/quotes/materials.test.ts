import { describe, expect, it } from 'vitest'
import { materialSummary, rollsFor, type MaterialFilament } from './materials'

const f = (
  product_id: string,
  color_hex: string,
  model_grams: number,
  extra: Partial<MaterialFilament> = {},
): MaterialFilament => ({
  product_id,
  color_hex,
  model_grams,
  support_grams: 0,
  purge_grams: 0,
  tower_grams: 0,
  ...extra,
})

describe('rollsFor', () => {
  it('rolos de 1 kg sempre para cima', () => {
    expect(rollsFor(0)).toBe(0)
    expect(rollsFor(1)).toBe(1)
    expect(rollsFor(1000)).toBe(1)
    expect(rollsFor(1000.5)).toBe(2)
    expect(rollsFor(2400)).toBe(3)
  })
})

describe('materialSummary', () => {
  it('soma por cor entre produtos e quantidades, com suporte, purga e torre', () => {
    const summary = materialSummary(
      [
        { product_id: 'vaso', quantity: 10 },
        { product_id: 'chaveiro', quantity: 50 },
      ],
      [
        f('vaso', '#ffffff', 80, { support_grams: 10, purge_grams: 5, tower_grams: 5 }),
        f('vaso', '#000000', 20),
        f('chaveiro', '#FFFFFF', 4),
        f('chaveiro', '#FF0000', 0),
      ],
    )
    expect(summary.colors).toEqual([
      { color: '#FFFFFF', grams: 1200, rolls: 2 },
      { color: '#000000', grams: 200, rolls: 1 },
    ])
    expect(summary.totalGrams).toBe(1400)
    expect(summary.totalRolls).toBe(3)
    expect(summary.missingItems).toBe(0)
  })

  it('exatamente 1 kg é 1 rolo; 1 g a mais já são 2', () => {
    expect(
      materialSummary([{ product_id: 'p', quantity: 4 }], [f('p', '#111111', 250)]).colors[0].rolls,
    ).toBe(1)
    expect(
      materialSummary([{ product_id: 'p', quantity: 4 }], [f('p', '#111111', 250.25)]).colors[0]
        .rolls,
    ).toBe(2)
  })

  it('ruído de ponto flutuante não vira grama nem rolo a mais', () => {
    const s = materialSummary([{ product_id: 'p', quantity: 50 }], [f('p', '#F2A33A', 39.38)])
    expect(s.colors[0]).toEqual({ color: '#F2A33A', grams: 1969, rolls: 2 })
    expect(rollsFor(1000.0000000001)).toBe(1)
  })

  it('itens avulsos ou sem filamento ficam de fora e são contados', () => {
    const summary = materialSummary(
      [
        { product_id: null, quantity: 3 },
        { product_id: 'sem-cor', quantity: 1 },
        { product_id: 'p', quantity: 1 },
      ],
      [f('sem-cor', '#222222', 0), f('p', '#333333', 30)],
    )
    expect(summary.missingItems).toBe(2)
    expect(summary.colors).toEqual([{ color: '#333333', grams: 30, rolls: 1 }])
  })

  it('pedido sem itens: vazio', () => {
    expect(materialSummary([], [])).toEqual({
      colors: [],
      totalGrams: 0,
      totalRolls: 0,
      missingItems: 0,
    })
  })
})
