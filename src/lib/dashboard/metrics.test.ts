import { describe, expect, it } from 'vitest'
import {
  averageTicket,
  budgetedTotal,
  conversion,
  deltaPercent,
  deltaPoints,
  docsInPeriod,
  greeting,
  isoWeek,
  machineDays,
  marginOf,
  withDocumentDiscounts,
  mondayOf,
  occupancy,
  periodMargin,
  periodRanges,
  quantitiesByProduct,
  topProducts,
  weeklySeries,
  whenLabel,
  type CostLine,
  type DocLike,
} from './metrics'

const NOW = new Date(2026, 11, 6, 15, 0, 0) // domingo
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString()
const doc = (id: string, status: string, ago: number): DocLike => ({
  id,
  status,
  created_at: daysAgo(ago),
})
const cost = (quote: string, total: number, unit: number | null, qty = 10, product = 'p1') =>
  ({
    quote_id: quote,
    product_id: product,
    product_name: product,
    quantity: qty,
    total,
    unit_cost: unit,
  }) satisfies CostLine

describe('períodos', () => {
  it('período anterior tem o mesmo tamanho e é adjacente', () => {
    const { current, previous } = periodRanges(30, NOW)
    expect(current.end.getTime() - current.start.getTime()).toBe(30 * 86_400_000)
    expect(previous.end.getTime()).toBe(current.start.getTime())
    expect(previous.end.getTime() - previous.start.getTime()).toBe(30 * 86_400_000)
  })

  it('separa documentos do período atual e do anterior', () => {
    const docs = [doc('a', 'draft', 2), doc('b', 'draft', 40), doc('c', 'draft', 90)]
    const { current, previous } = periodRanges(30, NOW)
    expect(docsInPeriod(docs, current, true).map((d) => d.id)).toEqual(['a'])
    expect(docsInPeriod(docs, previous).map((d) => d.id)).toEqual(['b'])
  })
})

describe('deltas', () => {
  it('percentual sobre a base anterior', () => {
    expect(deltaPercent(112, 100)).toBeCloseTo(12)
    expect(deltaPercent(50, 100)).toBeCloseTo(-50)
  })

  it('sem base devolve null', () => {
    expect(deltaPercent(100, 0)).toBeNull()
    expect(deltaPercent(100, null)).toBeNull()
    expect(deltaPoints(0.4, null)).toBeNull()
    expect(deltaPoints(null, 0.4)).toBeNull()
  })

  it('pontos percentuais entre frações', () => {
    expect(deltaPoints(0.41, 0.44)).toBeCloseTo(-3)
  })
})

describe('orçado e ticket médio', () => {
  const docs = [doc('a', 'sent', 1), doc('b', 'accepted', 2)]
  const totals = { a: 100, b: 300 }

  it('soma totais (documento sem total conta zero)', () => {
    expect(budgetedTotal(docs, totals)).toBe(400)
    expect(budgetedTotal([...docs, doc('c', 'draft', 1)], totals)).toBe(400)
  })

  it('ticket médio = total ÷ nº de documentos; null sem documentos', () => {
    expect(averageTicket(docs, totals)).toBe(200)
    expect(averageTicket([], totals)).toBeNull()
  })
})

describe('conversão', () => {
  it('ignora rascunhos no denominador', () => {
    const docs = [
      doc('a', 'accepted', 1),
      doc('b', 'sent', 1),
      doc('c', 'rejected', 1),
      doc('d', 'expired', 1),
      doc('e', 'draft', 1),
    ]
    expect(conversion(docs)).toEqual({ rate: 0.25, accepted: 1, decided: 4 })
  })

  it('sem denominador a taxa é null', () => {
    expect(conversion([doc('a', 'draft', 1)]).rate).toBeNull()
    expect(conversion([]).rate).toBeNull()
  })
})

describe('margem', () => {
  it('ignora itens sem custo na receita e no lucro', () => {
    const costs = [cost('a', 1000, 60), cost('a', 500, null)]
    expect(marginOf(costs)).toBeCloseTo((1000 - 600) / 1000)
  })

  it('o desconto do documento é repartido entre os itens e reduz a margem', () => {
    const costs = [cost('a', 1000, 60), cost('b', 1000, 60)]
    const discounted = withDocumentDiscounts(costs, { a: 0.9 })
    expect(discounted[0].total).toBe(900)
    expect(discounted[1]).toBe(costs[1])
    expect(marginOf(discounted.filter((l) => l.quote_id === 'a'))).toBeCloseTo((900 - 600) / 900)
  })

  it('null sem nenhum item com custo', () => {
    expect(marginOf([cost('a', 500, null)])).toBeNull()
    expect(marginOf([])).toBeNull()
  })

  it('usa os aceitos quando existem', () => {
    const docs = [doc('a', 'accepted', 1), doc('b', 'sent', 1)]
    const costs = [cost('a', 1000, 50), cost('b', 1000, 90)]
    const { margin, basis } = periodMargin(docs, costs)
    expect(basis).toBe('accepted')
    expect(margin).toBeCloseTo(0.5)
  })

  it('sem aceitos usa todos os documentos do período', () => {
    const docs = [doc('a', 'sent', 1), doc('b', 'draft', 1)]
    const costs = [cost('a', 1000, 50), cost('b', 1000, 70), cost('z', 1000, 0)]
    const { margin, basis } = periodMargin(docs, costs)
    expect(basis).toBe('all')
    expect(margin).toBeCloseTo((500 + 300) / 2000)
  })
})

describe('ocupação', () => {
  const lines = [
    { quote_id: 'a', product_id: 'p1', quantity: 10 },
    { quote_id: 'a', product_id: 'p1', quantity: 20 },
    { quote_id: 'b', product_id: 'p1', quantity: 10 },
    { quote_id: 'b', product_id: 'p2', quantity: 5 },
    { quote_id: 'b', product_id: null, quantity: 9 },
  ]

  it('agrupa quantidades distintas e ordenadas por produto', () => {
    expect(quantitiesByProduct(lines)).toEqual({ p1: [10, 20], p2: [5] })
  })

  it('soma os dias de cada linha pela faixa da sua quantidade', () => {
    const tiers = {
      p1: [
        { quantity: 10, days: 1 },
        { quantity: 20, days: 2.5 },
      ],
      p2: [{ quantity: 5, days: 0.5 }],
    }
    expect(machineDays(lines, tiers)).toBeCloseTo(1 + 2.5 + 1 + 0.5)
    expect(machineDays(lines, {})).toBe(0)
  })

  it('fração real, sem limitar a 100%', () => {
    expect(occupancy(15, 30)).toBe(0.5)
    expect(occupancy(45, 30)).toBe(1.5)
    expect(occupancy(5, 0)).toBe(0)
  })
})

describe('semanas', () => {
  it('numera semanas ISO e começa na segunda', () => {
    expect(isoWeek(new Date(2026, 0, 1))).toBe(1)
    expect(isoWeek(new Date(2026, 11, 31))).toBe(53)
    expect(mondayOf(NOW)).toEqual(new Date(2026, 10, 30))
  })

  it('devolve 8 semanas com rótulo S<semana> e agrega orçado/aceito', () => {
    const docs = [
      doc('a', 'accepted', 0),
      doc('b', 'sent', 1),
      doc('c', 'accepted', 8),
      doc('d', 'draft', 200),
    ]
    const series = weeklySeries(docs, { a: 100, b: 50, c: 70, d: 999 }, NOW)
    expect(series).toHaveLength(8)
    expect(series.map((w) => w.label)).toEqual([
      'S42',
      'S43',
      'S44',
      'S45',
      'S46',
      'S47',
      'S48',
      'S49',
    ])
    expect(series[7]).toMatchObject({ budgeted: 150, accepted: 100 })
    expect(series[6]).toMatchObject({ budgeted: 70, accepted: 70 })
    expect(series[0]).toMatchObject({ budgeted: 0, accepted: 0 })
  })
})

describe('produtos mais orçados', () => {
  const lines = [
    { quote_id: 'a', product_id: 'p1', product_name: 'Chaveiro', quantity: 100 },
    { quote_id: 'b', product_id: 'p1', product_name: 'Chaveiro', quantity: 50 },
    { quote_id: 'b', product_id: 'p2', product_name: 'Vaso', quantity: 30 },
    { quote_id: 'b', product_id: null, product_name: 'Avulso', quantity: 5 },
  ]

  it('soma unidades, ordena e calcula a proporção', () => {
    const top = topProducts(lines, null, 2)
    expect(top.map((p) => [p.name, p.units])).toEqual([
      ['Chaveiro', 150],
      ['Vaso', 30],
    ])
    expect(top[0].share).toBe(1)
    expect(top[1].share).toBeCloseTo(0.2)
    expect(top[0].margin).toBeNull()
  })

  it('margem por produto só com custos', () => {
    const top = topProducts(lines, [cost('a', 1000, 6, 100, 'p1'), cost('b', 500, null, 30, 'p2')])
    expect(top[0].margin).toBeCloseTo(0.4)
    expect(top[1].margin).toBeNull()
  })
})

describe('textos', () => {
  it('saudação por faixa de hora', () => {
    expect(greeting(new Date(2026, 0, 1, 8))).toBe('Bom dia')
    expect(greeting(new Date(2026, 0, 1, 14))).toBe('Boa tarde')
    expect(greeting(new Date(2026, 0, 1, 21))).toBe('Boa noite')
  })

  it('quando: hoje, ontem, N dias e data', () => {
    expect(whenLabel(daysAgo(0), NOW)).toBe('hoje')
    expect(whenLabel(daysAgo(1), NOW)).toBe('ontem')
    expect(whenLabel(daysAgo(4), NOW)).toBe('4 dias')
    expect(whenLabel(daysAgo(60), NOW)).toMatch(/^\d{2}\/\d{2}$/)
  })
})
