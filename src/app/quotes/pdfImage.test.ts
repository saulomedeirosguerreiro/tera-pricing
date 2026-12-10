import { afterEach, describe, expect, it, vi } from 'vitest'
import { pdfImageBox, pdfImageSrc } from './pdfImage'

afterEach(() => vi.unstubAllGlobals())

describe('pdfImageBox', () => {
  it('logo quadrada fica 36x36; logo alta fica mais estreita', () => {
    expect(pdfImageBox({ width: 200, height: 200 })).toEqual({ width: 36, height: 36 })
    expect(pdfImageBox({ width: 100, height: 200 })).toEqual({ width: 18, height: 36 })
  })
  it('logo larga ganha largura, até o limite, sem distorcer', () => {
    expect(pdfImageBox({ width: 200, height: 100 })).toEqual({ width: 72, height: 36 })
    expect(pdfImageBox({ width: 256, height: 64 })).toEqual({ width: 96, height: 24 })
  })
  it('tamanho desconhecido vira quadrado', () => {
    expect(pdfImageBox({ width: 0, height: 0 })).toEqual({ width: 36, height: 36 })
  })
})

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
