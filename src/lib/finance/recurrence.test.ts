import { describe, expect, it } from 'vitest'
import { endLabel, nextOccurrences, occurrenceDate, scheduleLabel } from './recurrence'

describe('occurrenceDate', () => {
  it('semanal e quinzenal andam em dias', () => {
    expect(occurrenceDate('2026-12-09', 'weekly', 2)).toBe('2026-12-23')
    expect(occurrenceDate('2026-12-09', 'biweekly', 1)).toBe('2026-12-23')
  })

  it('dia 31 cai no último dia do mês curto e volta a ser 31', () => {
    expect(occurrenceDate('2026-01-31', 'monthly', 1)).toBe('2026-02-28')
    expect(occurrenceDate('2026-01-31', 'monthly', 2)).toBe('2026-03-31')
  })

  it('bimestral, trimestral, semestral e anual', () => {
    expect(occurrenceDate('2026-12-09', 'bimonthly', 1)).toBe('2027-02-09')
    expect(occurrenceDate('2026-12-09', 'quarterly', 1)).toBe('2027-03-09')
    expect(occurrenceDate('2026-12-09', 'semiannual', 1)).toBe('2027-06-09')
    expect(occurrenceDate('2028-02-29', 'yearly', 1)).toBe('2029-02-28')
  })
})

describe('nextOccurrences', () => {
  const monthly = {
    frequency: 'monthly' as const,
    start_date: '2026-10-10',
    end_date: null,
    max_occurrences: null,
  }

  it('lista as próximas a partir de hoje', () => {
    expect(nextOccurrences(monthly, '2026-12-09', 3)).toEqual([
      '2026-12-10',
      '2027-01-10',
      '2027-02-10',
    ])
  })

  it('para na data final', () => {
    expect(nextOccurrences({ ...monthly, end_date: '2027-01-10' }, '2026-12-09', 3)).toEqual([
      '2026-12-10',
      '2027-01-10',
    ])
  })

  it('o número de vezes conta desde a primeira', () => {
    expect(nextOccurrences({ ...monthly, max_occurrences: 3 }, '2026-12-09', 3)).toEqual([
      '2026-12-10',
    ])
  })

  it('sem data de início não há prévia', () => {
    expect(nextOccurrences({ ...monthly, start_date: '' }, '2026-12-09', 3)).toEqual([])
  })
})

describe('textos', () => {
  it('descreve a regra', () => {
    expect(scheduleLabel('monthly', '2026-12-10')).toBe('Mensal, todo dia 10')
    expect(scheduleLabel('quarterly', '2026-12-10')).toBe('Trimestral, todo dia 10')
    expect(scheduleLabel('yearly', '2026-03-10')).toBe('Anual, todo 10/mar')
    expect(scheduleLabel('weekly', '2026-12-07')).toBe('Semanal, toda segunda')
    expect(scheduleLabel('weekly', '2026-12-12')).toBe('Semanal, todo sábado')
    expect(scheduleLabel('biweekly', '2026-12-12')).toBe('Quinzenal, a cada 14 dias')
  })

  it('descreve o término', () => {
    expect(endLabel({ end_date: null, max_occurrences: null })).toBe('sem data para acabar')
    expect(endLabel({ end_date: '2027-06-30', max_occurrences: null })).toBe('até 30/06/2027')
    expect(endLabel({ end_date: null, max_occurrences: 12 })).toBe('12 vezes')
  })
})
