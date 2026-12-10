import { describe, expect, it } from 'vitest'
import { fitImage, squarePhoto } from './images'

describe('fitImage', () => {
  it('sem suporte a canvas/decodificação (jsdom) devolve o arquivo original', async () => {
    const file = new File(['x'], 'logo.png', { type: 'image/png' })
    expect(await fitImage(file)).toBe(file)
  })
  it('SVG passa direto, sem virar bitmap', async () => {
    const file = new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' })
    expect(await fitImage(file)).toBe(file)
  })
})

describe('squarePhoto', () => {
  it('sem suporte a canvas/decodificação (jsdom) devolve o arquivo original', async () => {
    const file = new File(['x'], 'foto.png', { type: 'image/png' })
    expect(await squarePhoto(file)).toBe(file)
  })
})
