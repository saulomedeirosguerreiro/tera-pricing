import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Avatar } from './Avatar'

afterEach(cleanup)

describe('Avatar', () => {
  it('sem foto mostra as iniciais', () => {
    const { container } = render(<Avatar name="Casa Alecrim" />)
    expect(container.querySelector('img')).toBeNull()
    expect(container).toHaveTextContent('CA')
  })

  it('foto preenche e corta (cover); logo com fit="contain" aparece inteira', () => {
    const photo = render(<Avatar name="Ana" src="https://cdn/ana.webp" />)
    expect(photo.container.querySelector('img')).toHaveClass('object-cover')
    const logo = render(<Avatar name="VICTA" src="https://cdn/victa.png" fit="contain" />)
    const img = logo.container.querySelector('img')
    expect(img).toHaveClass('object-contain')
    expect(img).not.toHaveClass('object-cover')
    fireEvent.error(img!)
    expect(logo.container).toHaveTextContent('VI')
  })

  it('com foto mostra a imagem; se ela falhar, volta para as iniciais', () => {
    const { container } = render(<Avatar name="Casa Alecrim" src="https://cdn/logo.webp" />)
    const img = container.querySelector('img')
    expect(img?.getAttribute('src')).toBe('https://cdn/logo.webp')
    fireEvent.error(img!)
    expect(container.querySelector('img')).toBeNull()
    expect(container).toHaveTextContent('CA')
  })
})
