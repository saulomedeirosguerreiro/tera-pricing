import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { SupportButton } from './SupportButton'

function renderAt(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SupportButton />
    </MemoryRouter>,
  )
}

const bubble = () => screen.queryByRole('link', { name: 'Falar com o atendimento no WhatsApp' })

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('bolha de atendimento', () => {
  it('abre o WhatsApp e some quando a pessoa fecha', async () => {
    renderAt()
    expect(bubble()).toHaveAttribute('href', expect.stringContaining('wa.me/5585991041549'))

    await userEvent.click(screen.getByRole('button', { name: 'Ocultar o botão de atendimento' }))
    expect(bubble()).toBeNull()
    expect(localStorage.getItem('tera:supportHidden')).toBe('1')
  })

  it('fechada antes, não volta sozinha', () => {
    localStorage.setItem('tera:supportHidden', '1')
    renderAt()
    expect(bubble()).toBeNull()
  })
})
