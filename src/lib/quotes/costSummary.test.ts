import { describe, expect, it } from 'vitest'
import { costSummary } from './costSummary'

describe('costSummary', () => {
  it('calcula custo, lucro e margem quando todas as linhas têm custo', () => {
    const rows = [{ quantity: 10, total: 200, unit_cost: 12 }]
    expect(costSummary(rows, 200, 200)).toEqual({
      cost: 120,
      profit: 80,
      margin: 0.4,
      uncostedItems: 0,
    })
  })

  it('tira da receita as linhas sem custo, em vez de contar como 100% de lucro', () => {
    const rows = [
      { quantity: 10, total: 200, unit_cost: 12 },
      { quantity: 500, total: 2500, unit_cost: null },
    ]
    const summary = costSummary(rows, 2700, 2700)
    expect(summary.cost).toBe(120)
    expect(summary.profit).toBeCloseTo(80)
    expect(summary.margin).toBeCloseTo(0.4)
    expect(summary.uncostedItems).toBe(1)
  })

  it('reparte o desconto do documento antes de tirar as linhas sem custo', () => {
    const rows = [
      { quantity: 10, total: 200, unit_cost: 12 },
      { quantity: 10, total: 200, unit_cost: null },
    ]
    // 10% de desconto no documento: cada linha vale 180 depois dele.
    const summary = costSummary(rows, 400, 360)
    expect(summary.profit).toBeCloseTo(60)
    expect(summary.margin).toBeCloseTo(60 / 180)
  })

  it('brinde de item com custo mantém o custo e zera a receita', () => {
    const rows = [
      { quantity: 10, total: 200, unit_cost: 12 },
      { quantity: 5, total: 0, unit_cost: 12 },
    ]
    const summary = costSummary(rows, 200, 200)
    expect(summary.cost).toBe(180)
    expect(summary.profit).toBe(20)
    expect(summary.uncostedItems).toBe(0)
  })

  it('margem nula quando só há linhas sem custo', () => {
    const summary = costSummary([{ quantity: 2, total: 10, unit_cost: null }], 10, 10)
    expect(summary.margin).toBeNull()
    expect(summary.cost).toBe(0)
  })
})
