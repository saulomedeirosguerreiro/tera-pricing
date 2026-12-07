import { describe, expect, it } from 'vitest'
import { squarePhoto } from './images'

describe('squarePhoto', () => {
  it('sem suporte a canvas/decodificação (jsdom) devolve o arquivo original', async () => {
    const file = new File(['x'], 'foto.png', { type: 'image/png' })
    expect(await squarePhoto(file)).toBe(file)
  })
})
