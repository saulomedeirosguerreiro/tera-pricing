import { describe, expect, it } from 'vitest'
import {
  countedDifference,
  dayAccountLines,
  differenceLabel,
  pendingBefore,
  reopenCount,
  suggestedDay,
  type DayStatus,
} from './closing'

const account = (id: string, patch: object = {}) => ({
  id,
  name: id,
  opening_balance: 0,
  archived_at: null,
  created_at: '2026-11-01T12:00:00Z',
  ...patch,
})
const move = (account_id: string, direction: string, amount: number, occurred_on: string) => ({
  account_id,
  direction,
  amount,
  occurred_on,
})
const day = (d: string, status: DayStatus) => ({ day: d, status })

describe('dayAccountLines', () => {
  const accounts = [account('caixa'), account('banco', { opening_balance: 1000 })]
  const moves = [
    move('caixa', 'in', 500, '2026-12-01'),
    move('caixa', 'in', 300, '2026-12-02'),
    move('caixa', 'out', 120, '2026-12-02'),
    move('caixa', 'out', 200, '2026-12-02'),
    move('banco', 'in', 200, '2026-12-02'),
    move('caixa', 'in', 999, '2026-12-03'),
  ]

  it('saldo inicial vem dos dias anteriores; o dia seguinte não entra', () => {
    const [caixa, banco] = dayAccountLines(accounts, moves, '2026-12-02')
    expect(caixa).toMatchObject({
      opening: 500,
      inflow: 300,
      outflow: 320,
      expected: 480,
      moves: 3,
    })
    expect(banco).toMatchObject({
      opening: 1000,
      inflow: 200,
      outflow: 0,
      expected: 1200,
      moves: 1,
    })
  })

  it('conta sem movimento no dia mantém o saldo', () => {
    const [, banco] = dayAccountLines(accounts, moves, '2026-12-01')
    expect(banco).toMatchObject({ opening: 1000, expected: 1000, moves: 0 })
  })

  it('conta criada depois do dia fica de fora; arquivada só entra se já teve movimento', () => {
    const lines = dayAccountLines(
      [
        account('nova', { created_at: '2026-12-05T12:00:00Z' }),
        account('arquivada-vazia', { archived_at: '2026-12-01T00:00:00Z' }),
        account('caixa', { archived_at: '2026-12-10T00:00:00Z' }),
      ],
      moves,
      '2026-12-02',
    )
    expect(lines.map((l) => l.accountId)).toEqual(['caixa'])
  })

  it('não acumula erro de centavos', () => {
    const [line] = dayAccountLines(
      [account('a', { opening_balance: 0.1 })],
      [move('a', 'in', 0.2, '2026-12-02')],
      '2026-12-02',
    )
    expect(line.expected).toBe(0.3)
  })
})

describe('conferência', () => {
  it('diferença é conferido − esperado; vazio não é diferença', () => {
    expect(countedDifference(480, 470)).toBe(-10)
    expect(countedDifference(480, 480)).toBe(0)
    expect(countedDifference(480, NaN)).toBeNull()
  })

  it('nomeia sobra e falta', () => {
    expect(differenceLabel(0)).toBe('Confere')
    expect(differenceLabel(5)).toBe('Sobra')
    expect(differenceLabel(-5)).toBe('Falta')
  })
})

describe('ordem dos dias', () => {
  const days = [
    day('2026-12-04', 'in_progress'),
    day('2026-12-03', 'closed'),
    day('2026-12-02', 'pending'),
    day('2026-12-01', 'closed'),
  ]

  it('lista os pendentes anteriores, do mais antigo ao mais novo', () => {
    expect(pendingBefore(days, '2026-12-04')).toEqual(['2026-12-02'])
    expect(pendingBefore(days, '2026-12-02')).toEqual([])
  })

  it('sugere o pendente mais antigo, senão hoje', () => {
    expect(suggestedDay(days, '2026-12-04')).toBe('2026-12-02')
    expect(suggestedDay([day('2026-12-01', 'closed')], '2026-12-04')).toBe('2026-12-04')
  })

  it('reabrir um dia desfaz os fechados depois dele', () => {
    expect(reopenCount(days, '2026-12-01')).toBe(2)
    expect(reopenCount(days, '2026-12-03')).toBe(1)
  })
})
