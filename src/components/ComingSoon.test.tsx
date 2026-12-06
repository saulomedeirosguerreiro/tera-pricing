import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ComingSoon } from './ComingSoon'

describe('ComingSoon', () => {
  it('mostra o título e a fase informados', () => {
    render(<ComingSoon title="Produtos" phase="Fase 2c" />)

    expect(screen.getByText('Produtos')).toBeInTheDocument()
    expect(screen.getByText('Em construção — Fase 2c')).toBeInTheDocument()
  })
})
