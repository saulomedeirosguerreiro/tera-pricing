import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProductInput } from '../validation/products'
import { deleteProduct, productColumns, setProductImage, uploadProductImage } from './products'

const sb = vi.hoisted(() => ({
  update: vi.fn(),
  del: vi.fn(),
  eq: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
}))
vi.mock('../supabase/client', () => ({
  supabase: {
    from: () => ({
      update: (v: unknown) => (sb.update(v), { eq: sb.eq }),
      delete: () => (sb.del(), { eq: sb.eq }),
    }),
    storage: {
      from: () => ({ upload: sb.upload, remove: sb.remove }),
    },
  },
}))

beforeEach(() => {
  sb.eq.mockResolvedValue({ error: null })
  sb.upload.mockResolvedValue({ error: null })
  sb.remove.mockResolvedValue({ error: null })
})
afterEach(() => vi.clearAllMocks())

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

describe('foto do produto (Storage)', () => {
  it('upload usa a pasta da empresa e um nome novo a cada envio', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(123)
    const file = new File(['x'], 'image.webp', { type: 'image/webp' })
    expect(await uploadProductImage('org1', 'p1', file)).toBe('org1/products/p1-123.webp')
    expect(sb.upload).toHaveBeenCalledWith('org1/products/p1-123.webp', file, {
      contentType: 'image/webp',
      cacheControl: '31536000',
    })
  })

  it('trocar a foto grava o novo caminho e apaga o arquivo antigo', async () => {
    await setProductImage(
      { id: 'p1', image_path: 'org1/products/p1.png' },
      'org1/products/p1-2.webp',
    )
    expect(sb.update).toHaveBeenCalledWith({ image_path: 'org1/products/p1-2.webp' })
    expect(sb.remove).toHaveBeenCalledWith(['org1/products/p1.png'])
  })

  it('primeira foto não apaga nada; remover apaga, e falha ao apagar não quebra', async () => {
    await setProductImage({ id: 'p1', image_path: null }, 'org1/products/p1-2.webp')
    expect(sb.remove).not.toHaveBeenCalled()
    sb.remove.mockRejectedValue(new Error('boom'))
    await expect(
      setProductImage({ id: 'p1', image_path: 'org1/products/p1-2.webp' }, null),
    ).resolves.toBeUndefined()
    expect(sb.update).toHaveBeenLastCalledWith({ image_path: null })
    expect(sb.remove).toHaveBeenCalledWith(['org1/products/p1-2.webp'])
  })

  it('excluir o produto apaga a foto', async () => {
    await deleteProduct({ id: 'p1', image_path: 'org1/products/p1-2.webp' })
    expect(sb.del).toHaveBeenCalled()
    expect(sb.remove).toHaveBeenCalledWith(['org1/products/p1-2.webp'])
  })
})
