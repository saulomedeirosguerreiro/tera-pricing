import { describe, expect, it } from 'vitest'
import { companySettingsSchema, operationProfileSchema } from './operationProfiles'

const validProfile = {
  name: 'Padrão',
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
  price_mode: 'cascade' as const,
  guard_pct: 35,
  profit_pct: 100,
  tax_on_top: 'no' as const,
  margin_pct: 35,
  tax_pct: 6,
  fees_pct: 0,
  commission_pct: 0,
  round_step: 0.1,
  reseller_markup: 2,
}

describe('operationProfileSchema', () => {
  it('aceita um modelo de operação válido', () => {
    expect(operationProfileSchema.safeParse(validProfile).success).toBe(true)
  })
  it('rejeita preço de filamento zero ou negativo (não pode custar nada)', () => {
    expect(
      operationProfileSchema.safeParse({ ...validProfile, filament_price_kg: 0 }).success,
    ).toBe(false)
  })
  it('rejeita price_mode fora de cascade/margin', () => {
    expect(operationProfileSchema.safeParse({ ...validProfile, price_mode: 'flat' }).success).toBe(
      false,
    )
  })
  it('exige pelo menos 1 impressora', () => {
    expect(operationProfileSchema.safeParse({ ...validProfile, machines: 0 }).success).toBe(false)
  })
})

describe('companySettingsSchema', () => {
  it('exige nome da empresa e faixas de quantidade', () => {
    const valid = {
      name: 'Tera',
      default_model_rate: 80,
      default_commission_rate: 7,
      quantity_tiers: '1, 10, 25',
      doc_cnpj: '',
      doc_phone: '',
      doc_email: '',
      doc_city: '',
    }
    expect(companySettingsSchema.safeParse(valid).success).toBe(true)
    expect(companySettingsSchema.safeParse({ ...valid, name: '' }).success).toBe(false)
    expect(companySettingsSchema.safeParse({ ...valid, quantity_tiers: '' }).success).toBe(false)
  })

  it('e-mail da empresa: vazio ou um e-mail válido (recebe os lembretes)', () => {
    const base = {
      name: 'Tera',
      default_model_rate: 80,
      default_commission_rate: 7,
      quantity_tiers: '1',
      doc_cnpj: '',
      doc_phone: '',
      doc_city: '',
    }
    for (const email of ['', 'financeiro@tera.com.br', '  a@b.co  ']) {
      expect(companySettingsSchema.safeParse({ ...base, doc_email: email }).success).toBe(true)
    }
    for (const email of ['tera', 'a@b', 'a b@c.com']) {
      expect(companySettingsSchema.safeParse({ ...base, doc_email: email }).success).toBe(false)
    }
  })

  it('comissão padrão do vendedor entre 5% e 10%', () => {
    const base = {
      name: 'Tera',
      default_model_rate: 80,
      quantity_tiers: '1',
      doc_cnpj: '',
      doc_phone: '',
      doc_email: '',
      doc_city: '',
    }
    for (const rate of [5, 7, 7.5, 10]) {
      expect(
        companySettingsSchema.safeParse({ ...base, default_commission_rate: rate }).success,
      ).toBe(true)
    }
    for (const rate of [4.9, 10.1, 11, Number.NaN]) {
      expect(
        companySettingsSchema.safeParse({ ...base, default_commission_rate: rate }).success,
      ).toBe(false)
    }
  })
})
