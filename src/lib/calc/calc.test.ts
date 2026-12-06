import { describe, expect, it } from 'vitest'
import { base } from './base'
import { parseTime } from './parseTime'
import { quote } from './quote'
import { roundUp } from './roundUp'
import { defaultSelectedQuantity, tiers } from './tiers'
import type { CalcProduct, CalcProfile } from './types'

describe('parseTime', () => {
  it('soma horas e minutos ("4h53m" -> 293)', () => {
    expect(parseTime('4h53m')).toBe(293)
  })
  it('soma minutos e segundos ("7m16s" -> 7m16s em minutos)', () => {
    expect(parseTime('7m16s')).toBeCloseTo(7 + 16 / 60, 9)
  })
  it('soma dois trechos separados por "+" ("6m16s + 15m37s")', () => {
    expect(parseTime('6m16s + 15m37s')).toBeCloseTo(6 + 16 / 60 + 15 + 37 / 60, 9)
  })
  it('horas isoladas ("11h59m" -> 719)', () => {
    expect(parseTime('11h59m')).toBe(719)
  })
  it('número puro é tratado como minutos', () => {
    expect(parseTime('90')).toBe(90)
  })
  it('vazio/nulo é zero', () => {
    expect(parseTime(null)).toBe(0)
    expect(parseTime('')).toBe(0)
  })
})

describe('roundUp', () => {
  it('arredonda para o próximo múltiplo do passo', () => {
    expect(roundUp(34.061674, 0.1)).toBeCloseTo(34.1, 9)
  })
  it('sem passo (0), devolve o valor original', () => {
    expect(roundUp(34.061674, 0)).toBe(34.061674)
  })
  it('valor já exato no passo não sobe um degrau (epsilon)', () => {
    expect(roundUp(34.1, 0.1)).toBeCloseTo(34.1, 9)
  })
})

describe('tiers / defaultSelectedQuantity', () => {
  it('faz parse, deduplica e ordena a string de faixas', () => {
    expect(tiers('1, 10, 25, 50, 100, 250')).toEqual([1, 10, 25, 50, 100, 250])
    expect(tiers('50; 10, 10  1')).toEqual([1, 10, 50])
  })
  it('usa 50 como padrão quando está nas faixas', () => {
    expect(defaultSelectedQuantity([1, 10, 25, 50, 100, 250])).toBe(50)
  })
  it('usa a faixa do meio quando 50 não está presente', () => {
    expect(defaultSelectedQuantity([1, 5, 20, 40])).toBe(20)
  })
})

/** DEFAULT_SETTINGS from the original sketch (index.html:332-345), as seeded onto every new
 * organization's "Padrão" operation profile (supabase/migrations/20261206000006). */
const defaultProfile: CalcProfile = {
  filament_price_kg: 120,
  kwh_price: 0.95,
  printer_watts: 120,
  printer_price: 8000,
  printer_life_hours: 6000,
  maintenance_hour: 0.4,
  swap_seconds: 55,
  machines: 1,
  hours_per_day: 20,
  labor_rate_hour: 30,
  plate_setup_min: 10,
  order_setup_min: 30,
  fail_rate_pct: 0,
  price_mode: 'cascade',
  guard_pct: 35,
  profit_pct: 100,
  tax_on_top: 'no',
  margin_pct: 35,
  tax_pct: 6,
  fees_pct: 0,
  commission_pct: 0,
  round_step: 0.1,
  reseller_markup: 2,
}

/** "Modelo 5 cm" from the original sketch (index.html:362-365 / supabase/seed.sql). */
const modelo5cm: CalcProduct = {
  units_in_slice: 1,
  max_per_plate: 8,
  slice_time_minutes: parseTime('4h53m'),
  prep_time_minutes: parseTime('7m16s'),
  color_changes: 134,
  post_processing_min: 5,
  packaging_cost: 1.5,
  filaments: [
    {
      model_grams: 3.82,
      support_grams: 2.12,
      purge_grams: 24.45,
      tower_grams: 8.99,
      price_per_kg: null,
    },
    {
      model_grams: 0.13,
      support_grams: 0.13,
      purge_grams: 6.89,
      tower_grams: 1.26,
      price_per_kg: null,
    },
    {
      model_grams: 1.07,
      support_grams: 0.5,
      purge_grams: 11.64,
      tower_grams: 2.47,
      price_per_kg: null,
    },
    {
      model_grams: 0.04,
      support_grams: 0.01,
      purge_grams: 9.15,
      tower_grams: 0.67,
      price_per_kg: null,
    },
  ],
}

/** "Modelo 12 cm" from the original sketch (index.html:366-369). */
const modelo12cm: CalcProduct = {
  units_in_slice: 1,
  max_per_plate: 2,
  slice_time_minutes: parseTime('11h59m'),
  prep_time_minutes: parseTime('6m16s + 15m37s'),
  color_changes: 335,
  post_processing_min: 10,
  packaging_cost: 3.0,
  filaments: [
    {
      model_grams: 26.77,
      support_grams: 14.1,
      purge_grams: 39.28,
      tower_grams: 0,
      price_per_kg: null,
    },
    {
      model_grams: 1.06,
      support_grams: 0.49,
      purge_grams: 8.22,
      tower_grams: 0,
      price_per_kg: null,
    },
    {
      model_grams: 10.11,
      support_grams: 3.25,
      purge_grams: 28.52,
      tower_grams: 0,
      price_per_kg: null,
    },
    {
      model_grams: 0.78,
      support_grams: 0.98,
      purge_grams: 31.57,
      tower_grams: 0,
      price_per_kg: null,
    },
  ],
}

describe('quote — Modelo 5 cm × 50 un (golden fixture from supabase/seed.sql)', () => {
  const result = quote(modelo5cm, defaultProfile, 50)

  // supabase/seed.sql documents this exact fixture, hand-computed against the same formula:
  // unitCost ≈ 12.615435, price = R$34,10, total = R$1.705,00.
  it('reproduz o custo unitário, o preço e o total do fixture da Fase 1', () => {
    expect(result.unitCost).toBeCloseTo(12.615435, 5)
    expect(result.price).toBeCloseTo(34.1, 9)
    expect(result.total).toBeCloseTo(1705.0, 9)
  })

  it('reproduz o breakdown por unidade do cost_breakdown_snapshot do seed', () => {
    expect(result.parts.material).toBeCloseTo(0.9384, 6)
    expect(result.parts.waste).toBeCloseTo(1.100736, 6)
    expect(result.parts.energy).toBeCloseTo(0.344117, 5)
    expect(result.parts.machine).toBeCloseTo(5.232182, 5)
    expect(result.parts.labor).toBeCloseTo(3.5, 9)
    expect(result.parts.packaging).toBeCloseTo(1.5, 9)
    expect(result.parts.failure).toBe(0)
    expect(result.parts.taxes).toBeCloseTo(2.046, 6)
    expect(result.parts.guard).toBeCloseTo(4.415402, 5)
    expect(result.parts.profit).toBeCloseTo(15.023163, 5)
  })

  it('distribui 50 unidades em 7 mesas de até 8 (6 cheias + 1 de 2)', () => {
    expect(result.per).toBe(8)
    expect(result.plates).toBe(7)
  })

  it('não gera avisos nem erros (trocas de cor cabem no tempo do fatiamento)', () => {
    expect(result.warnings).toEqual([])
    expect(result.errors).toEqual([])
  })
})

describe('quote — Modelo 12 cm × 1 un (fixture calculado independentemente)', () => {
  const result = quote(modelo12cm, defaultProfile, 1)

  it('reproduz o custo unitário e o preço calculados à mão com a mesma fórmula', () => {
    expect(result.unitCost).toBeCloseTo(69.952811, 5)
    expect(result.price).toBeCloseTo(188.9, 9)
    expect(result.total).toBeCloseTo(188.9, 9)
    expect(result.taxesU).toBeCloseTo(11.334, 6)
    expect(result.profitU).toBeCloseTo(83.129705, 5)
    expect(result.guardU).toBeCloseTo(24.483484, 5)
  })

  it('uma única mesa com a única unidade do pedido', () => {
    expect(result.per).toBe(1)
    expect(result.plates).toBe(1)
  })
})

describe('quote — modo margem única', () => {
  const marginProfile: CalcProfile = { ...defaultProfile, price_mode: 'margin', margin_pct: 35 }

  it('usa preço = custo / (1 - impostos - margem), sem garantia nem lucro em cascata', () => {
    const result = quote(modelo5cm, marginProfile, 50)
    expect(result.cascade).toBe(false)
    expect(result.guardU).toBe(0)
    const denom =
      1 -
      (marginProfile.tax_pct + marginProfile.fees_pct + marginProfile.commission_pct) / 100 -
      marginProfile.margin_pct / 100
    expect(result.unitCost).toBeCloseTo(12.615435, 5)
    expect(roundUp(result.unitCost / denom, marginProfile.round_step)).toBeCloseTo(result.price, 9)
  })
})

describe('base — aviso quando as trocas de cor excedem o tempo de fatiamento', () => {
  it('ignora o tempo de trocas e emite aviso em vez de gerar unitMin negativo', () => {
    const tightProduct: CalcProduct = {
      units_in_slice: 1,
      max_per_plate: 1,
      slice_time_minutes: 10,
      prep_time_minutes: 1,
      color_changes: 1000, // 1000 * 55s / 60 = 916.67 min, muito mais que os 10 min totais
      post_processing_min: 0,
      packaging_cost: 0,
      filaments: [
        { model_grams: 1, support_grams: 0, purge_grams: 0, tower_grams: 0, price_per_kg: null },
      ],
    }
    const result = base(tightProduct, defaultProfile)
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0]).toContain('trocas')
    expect(result.swapMin).toBe(0)
    expect(result.unitMin).toBeCloseTo(9, 9) // (10 - 1) / 1
  })
})
