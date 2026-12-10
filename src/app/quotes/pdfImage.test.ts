import { afterEach, describe, expect, it, vi } from 'vitest'
import { pdfImageSrc } from './pdfImage'

afterEach(() => vi.unstubAllGlobals())

describe('pdfImageSrc', () => {
  it('sem suporte a decodificar imagem (jsdom) devolve null sem buscar nada', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await pdfImageSrc('https://cdn/logo.webp')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('falha de rede ou resposta com erro devolve null em vez de lançar', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn())
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    expect(await pdfImageSrc('https://cdn/logo.webp')).toBeNull()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }))
    expect(await pdfImageSrc('https://cdn/logo.webp')).toBeNull()
  })
})
