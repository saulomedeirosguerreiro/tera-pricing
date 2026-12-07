import { describe, expect, it } from 'vitest'
import { addBusinessDays, DEFAULT_LEAD_TIME_PARAMS, leadTime } from './leadTime'

// Segunda-feira, 7/12/2026.
const MONDAY = new Date(2026, 11, 7)
const ymd = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`

describe('addBusinessDays', () => {
  it('pula o fim de semana a partir de uma sexta', () => {
    expect(ymd(addBusinessDays(new Date(2026, 11, 11), 1))).toBe('2026-12-14')
  })
  it('5 dias úteis a partir de segunda caem na segunda seguinte', () => {
    expect(ymd(addBusinessDays(MONDAY, 5))).toBe('2026-12-14')
  })
  it('a partir de um sábado, 1 dia útil é segunda', () => {
    expect(ymd(addBusinessDays(new Date(2026, 11, 12), 1))).toBe('2026-12-14')
  })
  it('zero dias devolve o próprio dia', () => {
    expect(ymd(addBusinessDays(MONDAY, 0))).toBe('2026-12-7')
  })
})

describe('leadTime', () => {
  it('exemplo com os padrões: 100 peças × 2 h, 1 impressora', () => {
    // 100 × 2 × 1,2 = 240 h ÷ 16 = 15 dias + 3 + 1 + 4 = 23; faixa até ceil(27,6) = 28
    const result = leadTime(100, 2, DEFAULT_LEAD_TIME_PARAMS, MONDAY)
    expect(result).toMatchObject({ printDays: 15, businessDays: 23, maxBusinessDays: 28 })
    expect(ymd(result!.from)).toBe('2027-1-7')
    expect(ymd(result!.to)).toBe('2027-1-14')
  })

  it('arredonda os dias de impressão para cima', () => {
    // 10 × 1 × 1,2 = 12 h ÷ 16 = 0,75 -> 1
    expect(leadTime(10, 1, DEFAULT_LEAD_TIME_PARAMS, MONDAY)?.printDays).toBe(1)
  })

  it('não sobe um dia por erro de ponto flutuante', () => {
    // 50 × 0,8 × 1,2 = 48 h ÷ 16 = 3 exatos
    expect(leadTime(50, 0.8, DEFAULT_LEAD_TIME_PARAMS, MONDAY)?.printDays).toBe(3)
  })

  it('divide a impressão entre as impressoras', () => {
    const params = { ...DEFAULT_LEAD_TIME_PARAMS, printers: 4 }
    // 240 h ÷ (4 × 16) = 3,75 -> 4
    expect(leadTime(100, 2, params, MONDAY)).toMatchObject({ printDays: 4, businessDays: 12 })
  })

  it('usa os parâmetros informados (sem falha, sem fila, faixa 0%)', () => {
    const params = {
      ...DEFAULT_LEAD_TIME_PARAMS,
      failRatePct: 0,
      queueDays: 0,
      rangePct: 0,
    }
    expect(leadTime(16, 1, params, MONDAY)).toMatchObject({
      printDays: 1,
      businessDays: 6,
      maxBusinessDays: 6,
    })
  })

  it.each([
    [0, 2, DEFAULT_LEAD_TIME_PARAMS],
    [100, 0, DEFAULT_LEAD_TIME_PARAMS],
    [NaN, 2, DEFAULT_LEAD_TIME_PARAMS],
    [100, 2, { ...DEFAULT_LEAD_TIME_PARAMS, printers: 0 }],
    [100, 2, { ...DEFAULT_LEAD_TIME_PARAMS, hoursPerDay: 0 }],
    [100, 2, { ...DEFAULT_LEAD_TIME_PARAMS, queueDays: -1 }],
  ])('entrada inválida devolve null (%s peças, %s h)', (pieces, hours, params) => {
    expect(leadTime(pieces, hours, params, MONDAY)).toBeNull()
  })
})
