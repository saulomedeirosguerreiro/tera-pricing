import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  customerImageUrls,
  deleteCustomer,
  setCustomerImage,
  uploadCustomerImage,
} from './customers'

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
      from: () => ({
        upload: sb.upload,
        remove: sb.remove,
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn/org-assets/${path}` } }),
      }),
    },
  },
}))

beforeEach(() => {
  sb.eq.mockResolvedValue({ error: null })
  sb.upload.mockResolvedValue({ error: null })
  sb.remove.mockResolvedValue({ error: null })
})
afterEach(() => vi.clearAllMocks())

describe('foto do cliente (Storage)', () => {
  it('upload usa a pasta da empresa e um nome novo a cada envio', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(123)
    const file = new File(['x'], 'image.webp', { type: 'image/webp' })
    expect(await uploadCustomerImage('org1', 'c1', file)).toBe('org1/customers/c1-123.webp')
    expect(sb.upload).toHaveBeenCalledWith('org1/customers/c1-123.webp', file, {
      contentType: 'image/webp',
      cacheControl: '31536000',
    })
  })

  it('trocar a foto grava o novo caminho e apaga o arquivo antigo', async () => {
    await setCustomerImage(
      { id: 'c1', image_path: 'org1/customers/c1.png' },
      'org1/customers/c1-2.webp',
    )
    expect(sb.update).toHaveBeenCalledWith({ image_path: 'org1/customers/c1-2.webp' })
    expect(sb.remove).toHaveBeenCalledWith(['org1/customers/c1.png'])
  })

  it('primeira foto não apaga nada; remover apaga, e falha ao apagar não quebra', async () => {
    await setCustomerImage({ id: 'c1', image_path: null }, 'org1/customers/c1-2.webp')
    expect(sb.remove).not.toHaveBeenCalled()
    sb.remove.mockRejectedValue(new Error('boom'))
    await expect(
      setCustomerImage({ id: 'c1', image_path: 'org1/customers/c1-2.webp' }, null),
    ).resolves.toBeUndefined()
    expect(sb.update).toHaveBeenLastCalledWith({ image_path: null })
    expect(sb.remove).toHaveBeenCalledWith(['org1/customers/c1-2.webp'])
  })

  it('excluir o cliente apaga a foto', async () => {
    await deleteCustomer({ id: 'c1', image_path: 'org1/customers/c1-2.webp' })
    expect(sb.del).toHaveBeenCalled()
    expect(sb.remove).toHaveBeenCalledWith(['org1/customers/c1-2.webp'])
  })
})

describe('customerImageUrls', () => {
  it('mapeia só os clientes com foto para a URL pública', () => {
    const urls = customerImageUrls([
      { id: 'c1', image_path: 'org1/customers/c1-2.webp' },
      { id: 'c2', image_path: null },
    ])
    expect(urls.get('c1')).toBe('https://cdn/org-assets/org1/customers/c1-2.webp')
    expect(urls.has('c2')).toBe(false)
    expect(customerImageUrls(undefined).size).toBe(0)
  })
})
