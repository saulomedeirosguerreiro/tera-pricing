import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import PrivacyPage from './PrivacyPage'
import TermsPage from './TermsPage'

afterEach(cleanup)

describe('documentos legais', () => {
  it('os termos abrem sem login e apontam para a privacidade', () => {
    render(
      <MemoryRouter>
        <TermsPage />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Termos de uso', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Política de Privacidade' })).toHaveAttribute(
      'href',
      '/privacidade',
    )
  })

  it('a privacidade traz o WhatsApp do atendimento', () => {
    render(
      <MemoryRouter>
        <PrivacyPage />
      </MemoryRouter>,
    )
    expect(
      screen.getByRole('heading', { name: 'Política de privacidade', level: 1 }),
    ).toBeInTheDocument()
    const whats = screen.getAllByRole('link', { name: '(85) 99104-1549' })
    expect(whats[0]).toHaveAttribute('href', expect.stringContaining('wa.me/5585991041549'))
  })
})
