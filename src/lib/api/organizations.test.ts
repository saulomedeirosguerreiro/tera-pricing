import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { publicAssetUrl, setOrgLogo, uploadLogo } from './organizations'

const sb = vi.hoisted(() => ({
  update: vi.fn(),
  eq: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
}))
vi.mock('../supabase/client', () => ({
  supabase: {
    from: () => ({ update: (v: unknown) => (sb.update(v), { eq: sb.eq }) }),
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

describe('logo da empresa (Storage)', () => {
  it('upload fica na pasta logo/ da empresa com um nome novo a cada envio', async () => {
    // A policy de escrita olha o segundo segmento do caminho: a logo tem de continuar em `logo/`.
    vi.spyOn(Date, 'now').mockReturnValue(123)
    const file = new File(['x'], 'marca.png', { type: 'image/png' })
    expect(await uploadLogo('org1', file)).toBe('org1/logo/logo-123.png')
    expect(sb.upload).toHaveBeenCalledWith('org1/logo/logo-123.png', file, {
      contentType: 'image/png',
      cacheControl: '31536000',
    })
  })

  it('trocar a logo grava o novo caminho e apaga o arquivo antigo', async () => {
    await setOrgLogo({ id: 'org1', logo_path: 'org1/logo/logo.png' }, 'org1/logo/logo-2.png')
    expect(sb.update).toHaveBeenCalledWith({ logo_path: 'org1/logo/logo-2.png' })
    expect(sb.remove).toHaveBeenCalledWith(['org1/logo/logo.png'])
  })

  it('primeira logo não apaga nada; remover apaga, e falha ao apagar não quebra', async () => {
    await setOrgLogo({ id: 'org1', logo_path: null }, 'org1/logo/logo-2.png')
    expect(sb.remove).not.toHaveBeenCalled()
    sb.remove.mockRejectedValue(new Error('boom'))
    await expect(
      setOrgLogo({ id: 'org1', logo_path: 'org1/logo/logo-2.png' }, null),
    ).resolves.toBeUndefined()
    expect(sb.update).toHaveBeenLastCalledWith({ logo_path: null })
    expect(sb.remove).toHaveBeenCalledWith(['org1/logo/logo-2.png'])
  })
})

describe('publicAssetUrl', () => {
  it('monta a URL pública do bucket a partir do caminho', () => {
    expect(publicAssetUrl('org1/logo/logo-2.png')).toBe(
      'https://cdn/org-assets/org1/logo/logo-2.png',
    )
  })
})
