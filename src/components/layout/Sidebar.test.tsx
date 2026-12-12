import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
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

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  localStorage.clear()
})

describe('Sidebar', () => {
  it('a saída tem rótulo visível e desloga', async () => {
    renderSidebar()
    const sair = screen.getByRole('button', { name: 'Sair da conta' })
    expect(sair).toHaveTextContent('Sair da conta')

    await userEvent.click(sair)
    expect(api.signOut).toHaveBeenCalled()
  })

  it('recolhida, a saída continua acessível pelo nome', async () => {
    renderSidebar()
    await userEvent.click(screen.getByRole('button', { name: 'Recolher menu' }))
    expect(screen.getByRole('button', { name: 'Sair da conta' })).toBeInTheDocument()
    // O nome de quem está logado não some para quem usa leitor de tela.
    expect(screen.getByText('Ana Souza, Proprietário')).toBeInTheDocument()
  })
})
