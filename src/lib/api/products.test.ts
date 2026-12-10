import { describe, expect, it, vi } from 'vitest'
import type { ProductInput } from '../validation/products'
import { productColumns } from './products'

vi.mock('../supabase/client', () => ({ supabase: {} }))

const filament = {
  color_hex: '#F2A33A',
  model_grams: 3.82,
  support_grams: 2.12,
  purge_grams: 24.45,
  tower_grams: 8.99,
  price_per_kg: null,
}

const printed: ProductInput = {
  kind: 'print',
  name: 'Modelo 5 cm',
  operation_profile_id: 'profile1',
  slice_time_raw: '4h53m',
  prep_time_raw: '7m16s',
  color_changes: 134,
  post_processing_min: 5,
  packaging_cost: 1.5,
  sale_price: 99,
  filaments: [filament],
}

describe('productColumns', () => {
  it('produto impresso mantém os campos de impressão e nunca grava preço de venda', () => {
    const { columns, filaments } = productColumns(printed)
    expect(columns).toMatchObject({
      kind: 'print',
      operation_profile_id: 'profile1',
      slice_time_raw: '4h53m',
      packaging_cost: 1.5,
      sale_price: null,
    })
    expect(filaments).toEqual([filament])
  })

  it('acessório grava só nome e preço: sem modelo, sem filamento e com a impressão zerada', () => {
    // O formulário ainda carrega os valores dos campos escondidos; nada disso pode ir ao banco.
    const { columns, filaments } = productColumns({
      ...printed,
      kind: 'accessory',
      name: 'Caixa presente',
      sale_price: 5,
    })
    expect(columns).toEqual({
      kind: 'accessory',
      name: 'Caixa presente',
      sale_price: 5,
      operation_profile_id: null,
      slice_time_raw: '0',
      prep_time_raw: '0',
      color_changes: 0,
      post_processing_min: 0,
      packaging_cost: 0,
    })
    expect(filaments).toEqual([])
  })
})
