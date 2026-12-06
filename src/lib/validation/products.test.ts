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
    name: 'Modelo 5 cm',
    operation_profile_id: 'any-id',
    units_in_slice: 1,
    max_per_plate: null,
    slice_time_raw: '4h53m',
    prep_time_raw: '7m16s',
    color_changes: 134,
    post_processing_min: 5,
    packaging_cost: 1.5,
    filaments: [validFilament],
  }

  it('aceita um produto válido com max_per_plate nulo', () => {
    expect(productSchema.safeParse(validProduct).success).toBe(true)
  })
  it('exige ao menos um filamento', () => {
    expect(productSchema.safeParse({ ...validProduct, filaments: [] }).success).toBe(false)
  })
  it('exige o tempo total (não aceita vazio)', () => {
    expect(productSchema.safeParse({ ...validProduct, slice_time_raw: '' }).success).toBe(false)
  })
})
