import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteSeller, setSellerPhoto, uploadSellerPhoto } from './sellers'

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
    storage: { from: () => ({ upload: sb.upload, remove: sb.remove }) },
  },
}))

beforeEach(() => {
  sb.eq.mockResolvedValue({ error: null })
  sb.upload.mockResolvedValue({ error: null })
  sb.remove.mockResolvedValue({ error: null })
})
afterEach(() => vi.clearAllMocks())

describe('foto do vendedor (Storage)', () => {
  it('upload usa a pasta da empresa e um nome novo a cada envio', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(123)
    const file = new File(['x'], 'photo.webp', { type: 'image/webp' })
    expect(await uploadSellerPhoto('org1', 's1', file)).toBe('org1/sellers/s1-123.webp')
    expect(sb.upload).toHaveBeenCalledWith('org1/sellers/s1-123.webp', file, {
      contentType: 'image/webp',
      cacheControl: '31536000',
    })
  })

  it('trocar a foto grava o novo caminho e apaga o arquivo antigo', async () => {
    await setSellerPhoto(
      { id: 's1', image_path: 'org1/sellers/s1-1.webp' },
      'org1/sellers/s1-2.webp',
    )
    expect(sb.update).toHaveBeenCalledWith({ image_path: 'org1/sellers/s1-2.webp' })
    expect(sb.remove).toHaveBeenCalledWith(['org1/sellers/s1-1.webp'])
  })

  it('primeira foto não apaga nada; falha ao apagar não quebra', async () => {
    await setSellerPhoto({ id: 's1', image_path: null }, 'org1/sellers/s1-2.webp')
    expect(sb.remove).not.toHaveBeenCalled()
    sb.remove.mockRejectedValue(new Error('boom'))
    await expect(
      setSellerPhoto({ id: 's1', image_path: 'org1/sellers/s1-2.webp' }, null),
    ).resolves.toBeUndefined()
  })

  it('excluir o vendedor apaga a foto', async () => {
    await deleteSeller({ id: 's1', image_path: 'org1/sellers/s1-2.webp' })
    expect(sb.del).toHaveBeenCalled()
    expect(sb.remove).toHaveBeenCalledWith(['org1/sellers/s1-2.webp'])
  })
})
