import { describe, expect, it } from 'vitest'
import {
  aging,
  balanceHistory,
  cashFlowSeries,
  categoryBreakdown,
  dueSoon,
  flowTotals,
  granularityFor,
  overdueEntries,
  previousRange,
  projectBalance,
  spanOf,
  variation,
} from './cashflow'

const move = (direction: 'in' | 'out', amount: number, occurred_on: string, over: object = {}) => ({
  direction,
  amount,
  occurred_on,
  category_id: null as string | null,
  transfer_id: null as string | null,
  ...over,
})
const entry = (
  direction: 'receivable' | 'payable',
  amount: number,
  due_date: string,
  over: object = {},
) => ({ direction, amount, paid_amount: 0, due_date, status: 'open', ...over })

describe('granularidade', () => {
  it('mês por dia, trimestre por semana, ano por mês', () => {
    expect(granularityFor({ from: '2026-12-01', to: '2026-12-31' })).toBe('day')
    expect(granularityFor({ from: '2026-10-01', to: '2026-12-31' })).toBe('week')
    expect(granularityFor({ from: '2026-01-01', to: '2026-12-31' })).toBe('month')
  })
  it('"Tudo" vai da primeira movimentação até hoje', () => {
    expect(
      spanOf([move('in', 1, '2026-03-10'), move('in', 1, '2026-11-02')], '2026-12-09'),
    ).toEqual({
      from: '2026-03-10',
      to: '2026-12-09',
    })
    expect(spanOf([], '2026-12-09')).toEqual({ from: '2026-12-09', to: '2026-12-09' })
  })
})

describe('fluxo de caixa', () => {
  const moves = [
    move('in', 300, '2026-12-01'),
    move('out', 120.5, '2026-12-01'),
    move('in', 50, '2026-12-03'),
    move('out', 999, '2026-12-03', { transfer_id: 't1' }),
    move('in', 999, '2026-12-03', { transfer_id: 't1' }),
    move('in', 70, '2026-11-30'),
  ]

  it('por dia: preenche os dias vazios e ignora transferências e o que está fora do período', () => {
    const series = cashFlowSeries(moves, { from: '2026-12-01', to: '2026-12-03' })
    expect(series.map((b) => [b.label, b.inflow, b.outflow, b.net])).toEqual([
      ['01/12', 300, 120.5, 179.5],
      ['02/12', 0, 0, 0],
      ['03/12', 50, 0, 50],
    ])
    expect(flowTotals(moves, { from: '2026-12-01', to: '2026-12-03' })).toEqual({
      inflow: 350,
      outflow: 120.5,
      result: 229.5,
    })
  })

  it('por semana: a semana começa na segunda', () => {
    const series = cashFlowSeries(moves, { from: '2026-11-30', to: '2026-12-08' }, 'week')
    expect(series.map((b) => [b.key, b.title, b.inflow])).toEqual([
      ['2026-11-30', 'Semana de 30/11', 420],
      ['2026-12-07', 'Semana de 07/12', 0],
    ])
  })

  it('por mês: vira o ano', () => {
    const series = cashFlowSeries(moves, { from: '2026-11-15', to: '2027-01-10' }, 'month')
    expect(series.map((b) => [b.label, b.inflow])).toEqual([
      ['nov/26', 70],
      ['dez/26', 350],
      ['jan/27', 0],
    ])
  })
})

describe('comparação com o período anterior', () => {
  it('mês cheio compara com o mês anterior inteiro', () => {
    expect(previousRange({ from: '2026-12-01', to: '2026-12-31' })).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    })
    expect(previousRange({ from: '2026-01-01', to: '2026-12-31' })).toEqual({
      from: '2025-01-01',
      to: '2025-12-31',
    })
  })
  it('intervalo qualquer compara com os mesmos dias logo antes', () => {
    expect(previousRange({ from: '2026-12-05', to: '2026-12-09' })).toEqual({
      from: '2026-11-30',
      to: '2026-12-04',
    })
  })
  it('variação: sem base não compara; base negativa mede pelo módulo', () => {
    expect(variation(150, 100)).toBe(50)
    expect(variation(50, 0)).toBeNull()
    expect(variation(100, -100)).toBe(200)
  })
})

describe('saldo', () => {
  it('histórico volta do saldo atual desfazendo as movimentações', () => {
    const history = balanceHistory(
      1000,
      [
        move('in', 200, '2026-12-09'),
        move('out', 50, '2026-12-08'),
        move('in', 500, '2026-12-01'),
        move('in', 100, '2026-12-20'), // lançada à frente: já está no saldo das contas
      ],
      '2026-12-07',
      '2026-12-09',
    )
    expect(history).toEqual([
      { date: '2026-12-07', balance: 750 },
      { date: '2026-12-08', balance: 700 },
      { date: '2026-12-09', balance: 900 },
    ])
  })

  it('projeção: aberto entra no vencimento; vencido conta a partir de amanhã', () => {
    const projection = projectBalance(
      500,
      [
        entry('payable', 800, '2026-12-11'),
        entry('receivable', 1000, '2026-12-12', { paid_amount: 400 }),
        entry('payable', 100, '2026-12-01'), // vencida
        entry('receivable', 9999, '2026-12-11', { status: 'cancelled' }),
        entry('payable', 9999, '2027-03-01'), // fora do horizonte
      ],
      '2026-12-09',
      5,
    )
    expect(projection.points.map((p) => p.balance)).toEqual([500, 400, -400, 200, 200, 200])
    expect(projection.firstNegative).toBe('2026-12-11')
    expect(projection.lowest).toMatchObject({ date: '2026-12-11', balance: -400 })
    expect(projection.end).toBe(200)
  })

  it('projeção sem contas em aberto fica no saldo de hoje', () => {
    const projection = projectBalance(300, [], '2026-12-09', 30)
    expect(projection.points).toHaveLength(31)
    expect(projection.firstNegative).toBeNull()
    expect(projection.end).toBe(300)
  })
})

describe('aging', () => {
  it('separa a vencer e as faixas de atraso; pagas e canceladas ficam fora', () => {
    const result = aging(
      [
        entry('receivable', 100, '2026-12-09'), // vence hoje: ainda não está atrasada
        entry('receivable', 200, '2026-12-08'),
        entry('receivable', 300, '2026-11-09'), // 30 dias
        entry('receivable', 400, '2026-11-08'), // 31 dias
        entry('receivable', 500, '2026-09-01'),
        entry('receivable', 50, '2026-09-01', { paid_amount: 50 }),
        entry('payable', 999, '2026-09-01'),
      ],
      'receivable',
      '2026-12-09',
    )
    expect(result.rows.map((r) => [r.amount, r.count])).toEqual([
      [100, 1],
      [500, 2],
      [400, 1],
      [500, 1],
    ])
    expect(result.total).toBe(1500)
    expect(result.overdue).toBe(1400)
  })
})

describe('categorias', () => {
  const range = { from: '2026-12-01', to: '2026-12-31' }
  const categories = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: `Cat ${id.toUpperCase()}` }))

  it('ordena, soma a participação e junta o excedente em "Outras"', () => {
    const moves = [
      move('out', 500, '2026-12-02', { category_id: 'a' }),
      move('out', 300, '2026-12-02', { category_id: 'b' }),
      move('out', 100, '2026-12-03', { category_id: 'c' }),
      move('out', 60, '2026-12-03', { category_id: 'd' }),
      move('out', 40, '2026-12-03'),
      move('in', 9999, '2026-12-03', { category_id: 'a' }),
      move('out', 9999, '2026-12-03', { transfer_id: 't' }),
    ]
    const slices = categoryBreakdown(moves, categories, 'out', range, 2)
    expect(slices.map((s) => [s.name, s.amount])).toEqual([
      ['Cat A', 500],
      ['Cat B', 300],
      ['Outras', 200],
    ])
    expect(slices[0].share).toBe(0.5)
  })

  it('um só excedente aparece com o próprio nome; sem movimento, lista vazia', () => {
    const moves = [
      move('out', 500, '2026-12-02', { category_id: 'a' }),
      move('out', 40, '2026-12-03'),
    ]
    expect(categoryBreakdown(moves, categories, 'out', range, 1).map((s) => s.name)).toEqual([
      'Cat A',
      'Sem categoria',
    ])
    expect(categoryBreakdown(moves, categories, 'in', range)).toEqual([])
  })
})

describe('vencimentos', () => {
  const entries = [
    entry('payable', 100, '2026-12-16'),
    entry('payable', 100, '2026-12-17'),
    entry('receivable', 300, '2026-12-09'),
    entry('payable', 50, '2026-12-01'),
    entry('payable', 80, '2026-11-01'),
    entry('payable', 80, '2026-11-01', { paid_amount: 80 }),
  ]
  it('próximos 7 dias inclui hoje e o sétimo dia', () => {
    expect(dueSoon(entries, '2026-12-09').map((e) => e.due_date)).toEqual([
      '2026-12-09',
      '2026-12-16',
    ])
  })
  it('atrasadas: da mais antiga para a mais nova, só o que está aberto', () => {
    expect(overdueEntries(entries, '2026-12-09').map((e) => e.due_date)).toEqual([
      '2026-11-01',
      '2026-12-01',
    ])
  })
})
