import { describe, expect, it } from 'vitest'
import { filamentSchema, productSchema } from './products'

const validFilament = {
  color_hex: '#F2A33A',
  model_grams: 3.82,
  support_grams: 2.12,
  purge_grams: 24.45,
  tower_grams: 8.99,
  price_per_kg: null,
}

describe('filamentSchema', () => {
  it('aceita price_per_kg nulo (usa o preço padrão do perfil)', () => {
    expect(filamentSchema.safeParse(validFilament).success).toBe(true)
  })
  it('rejeita cor fora do formato #RRGGBB', () => {
    expect(filamentSchema.safeParse({ ...validFilament, color_hex: 'laranja' }).success).toBe(false)
  })
  it('rejeita price_per_kg zero (deve ser null, não 0 — bug do esboço original)', () => {
    expect(filamentSchema.safeParse({ ...validFilament, price_per_kg: 0 }).success).toBe(false)
  })
})

describe('productSchema', () => {
  const validProduct = {
    kind: 'print' as const,
    name: 'Modelo 5 cm',
    operation_profile_id: 'any-id',
    slice_time_raw: '4h53m',
    prep_time_raw: '7m16s',
    color_changes: 134,
    post_processing_min: 5,
    packaging_cost: 1.5,
    sale_price: null,
    filaments: [validFilament],
  }
  const validAccessory = {
    kind: 'accessory' as const,
    name: 'Caixa presente',
    operation_profile_id: '',
    slice_time_raw: '',
    prep_time_raw: '',
    color_changes: 0,
    post_processing_min: 0,
    packaging_cost: 0,
    sale_price: 5,
    filaments: [],
  }

  it('aceita um produto válido', () => {
    expect(productSchema.safeParse(validProduct).success).toBe(true)
  })
  it('exige ao menos um filamento', () => {
    expect(productSchema.safeParse({ ...validProduct, filaments: [] }).success).toBe(false)
  })
  it('exige o tempo total (não aceita vazio)', () => {
    expect(productSchema.safeParse({ ...validProduct, slice_time_raw: '' }).success).toBe(false)
  })
  it('exige o modelo de operação no produto impresso', () => {
    const result = productSchema.safeParse({ ...validProduct, operation_profile_id: '' })
    expect(result.success).toBe(false)
  })
  it('aceita acessório sem modelo, tempo nem filamento', () => {
    expect(productSchema.safeParse(validAccessory).success).toBe(true)
  })
  it('exige o preço de venda no acessório', () => {
    const result = productSchema.safeParse({ ...validAccessory, sale_price: null })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.path).toEqual(['sale_price'])
  })
  it('rejeita preço de venda negativo', () => {
    expect(productSchema.safeParse({ ...validAccessory, sale_price: -1 }).success).toBe(false)
  })
})
