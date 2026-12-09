import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TopBar } from './TopBar'

// O sino tem seus próprios testes (NotificationBell.test.tsx) e depende de org + react-query.
vi.mock('./NotificationBell', () => ({ NotificationBell: () => null }))

function renderAt(url = '/quotes') {
  const router = createMemoryRouter(
    [
      { path: '/quotes', element: <TopBar onSearch={vi.fn()} /> },
      {
        path: '/quotes/new',
        element: (
          <>
            <TopBar onSearch={vi.fn()} />
            <p>formulário</p>
          </>
        ),
      },
    ],
    { initialEntries: [url] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const chooser = () => screen.getByRole('dialog', { name: 'Que tipo de orçamento?' })

afterEach(cleanup)

describe('TopBar — novo orçamento', () => {
  it('abre o modal sem sair da página', async () => {
    const router = renderAt()
    await userEvent.click(screen.getByRole('button', { name: /novo orçamento/i }))
    expect(chooser()).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/quotes')
  })

  it('escolher o padrão leva para o formulário padrão', async () => {
    const router = renderAt()
    await userEvent.click(screen.getByRole('button', { name: /novo orçamento/i }))
    await userEvent.click(within(chooser()).getByRole('button', { name: /orçamento padrão/i }))
    expect(router.state.location.pathname).toBe('/quotes/new')
    expect(router.state.location.search).toBe('?mode=standard')
  })

  it('escolher o rápido leva para o formulário rápido', async () => {
    const router = renderAt()
    await userEvent.click(screen.getByRole('button', { name: /novo orçamento/i }))
    await userEvent.click(within(chooser()).getByRole('button', { name: /orçamento rápido/i }))
    expect(router.state.location.pathname).toBe('/quotes/new')
    expect(router.state.location.search).toBe('?mode=quick')
  })

  it('fechar sem escolher não navega', async () => {
    const router = renderAt()
    await userEvent.click(screen.getByRole('button', { name: /novo orçamento/i }))
    await userEvent.click(within(chooser()).getByRole('button', { name: /fechar/i }))
    expect(router.state.location.pathname).toBe('/quotes')
  })

  it('o atalho ⚡ vai direto para o rápido, sem modal', async () => {
    const router = renderAt()
    await userEvent.click(screen.getByRole('button', { name: /^orçamento rápido$/i }))
    expect(router.state.location.search).toBe('?mode=quick')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('esconde os botões no próprio formulário de criação', () => {
    renderAt('/quotes/new')
    expect(screen.queryByRole('button', { name: /novo orçamento/i })).not.toBeInTheDocument()
  })
})
