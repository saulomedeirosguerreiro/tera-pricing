import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Sidebar } from './Sidebar'

const api = vi.hoisted(() => ({ signOut: vi.fn() }))

vi.mock('../../lib/supabase/client', () => ({ supabase: { auth: { signOut: api.signOut } } }))
vi.mock('../../lib/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { email: 'ana.souza@exemplo.com' } } }),
}))
vi.mock('../../lib/org/OrgProvider', () => ({
  useOrg: () => ({
    memberships: [],
    activeMembership: { role: 'owner', organization: { id: 'o1', name: 'Oficina' } },
    setActiveOrgId: vi.fn(),
  }),
}))
vi.mock('../../lib/api/operationProfiles', () => ({ listOperationProfiles: vi.fn() }))

function renderSidebar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const accountCard = () => screen.getByRole('button', { name: 'Sua conta — Oficina' })

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  localStorage.clear()
})

describe('Sidebar', () => {
  it('o card da empresa abre o menu da conta, com quem está logado e a saída', async () => {
    renderSidebar()
    // O <dialog> existe sempre; fechado, não tem o atributo open.
    expect(screen.getByRole('dialog', { hidden: true })).not.toHaveAttribute('open')

    await userEvent.click(accountCard())
    const menu = screen.getByRole('dialog', { hidden: true })
    expect(within(menu).getByText('Ana Souza')).toBeInTheDocument()
    expect(within(menu).getByText('ana.souza@exemplo.com')).toBeInTheDocument()
    expect(within(menu).getByRole('link', { name: /Meu perfil/ })).toHaveAttribute(
      'href',
      '/perfil',
    )

    await userEvent.click(within(menu).getByRole('button', { name: /Sair da conta/ }))
    expect(api.signOut).toHaveBeenCalled()
  })

  it('recolhida, o card continua abrindo o menu', async () => {
    renderSidebar()
    await userEvent.click(screen.getByRole('button', { name: 'Recolher menu' }))
    await userEvent.click(accountCard())
    expect(screen.getByRole('dialog', { hidden: true })).toHaveAttribute('open')
  })
})
