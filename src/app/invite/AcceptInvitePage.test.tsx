import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AcceptInvitePage from './AcceptInvitePage'

const state = vi.hoisted(() => ({ email: null as string | null }))
const api = vi.hoisted(() => ({
  peekInvitation: vi.fn(),
  acceptInvitation: vi.fn(),
  signOut: vi.fn(),
  setActiveOrgId: vi.fn(),
}))

vi.mock('../../lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    session: state.email ? { user: { id: 'u1', email: state.email } } : null,
    loading: false,
  }),
}))
vi.mock('../../lib/org/OrgProvider', () => ({
  useOrg: () => ({ refetch: () => Promise.resolve(), setActiveOrgId: api.setActiveOrgId }),
}))
vi.mock('../../lib/supabase/client', () => ({ supabase: { auth: { signOut: api.signOut } } }))
vi.mock('../../lib/api/members', async (orig) => ({
  ...(await orig<object>()),
  peekInvitation: api.peekInvitation,
  acceptInvitation: api.acceptInvitation,
}))

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/invite/tok']}>
        <Routes>
          <Route path="/invite/:token" element={<AcceptInvitePage />} />
          <Route path="/" element={<p>início</p>} />
          <Route path="/signup" element={<p>cadastro</p>} />
          <Route path="/login" element={<p>login</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const valid = { orgName: 'Tera 3D', email: 'ana@x.com', role: 'operator', status: 'valid' }

beforeEach(() => {
  state.email = null
  api.peekInvitation.mockResolvedValue(valid)
  api.acceptInvitation.mockResolvedValue({ orgId: 'org1', role: 'operator' })
  api.signOut.mockResolvedValue({})
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  localStorage.clear()
})

describe('AcceptInvitePage', () => {
  it('sem login: mostra empresa e papel, guarda o convite e leva ao cadastro', async () => {
    renderPage()
    expect(await screen.findByText('Tera 3D')).toBeInTheDocument()
    expect(screen.getByText('Operador')).toBeInTheDocument()
    expect(screen.getByText('ana@x.com')).toBeInTheDocument()
    await waitFor(() => expect(localStorage.getItem('tera.pendingInvite')).toBe('tok'))
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(screen.getByText('cadastro')).toBeInTheDocument()
  })

  it('logado com o e-mail convidado (outra caixa): entra na empresa só ao clicar', async () => {
    state.email = 'ANA@x.com'
    renderPage()
    const button = await screen.findByRole('button', { name: 'Entrar na empresa' })
    expect(api.acceptInvitation).not.toHaveBeenCalled()
    await userEvent.click(button)
    await waitFor(() => expect(screen.getByText('início')).toBeInTheDocument())
    expect(api.acceptInvitation).toHaveBeenCalledWith('tok')
    expect(api.setActiveOrgId).toHaveBeenCalledWith('org1')
    expect(localStorage.getItem('tera.pendingInvite')).toBeNull()
  })

  it('logado com outro e-mail: avisa e permite trocar de conta', async () => {
    state.email = 'bia@x.com'
    renderPage()
    expect(await screen.findByText('Convite para outro e-mail')).toBeInTheDocument()
    expect(screen.getByText('bia@x.com')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sair e entrar com outra conta' }))
    await waitFor(() => expect(screen.getByText('login')).toBeInTheDocument())
    expect(api.signOut).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Entrar na empresa' })).not.toBeInTheDocument()
  })

  it('convite vencido ou inexistente: erro e esquece o convite guardado', async () => {
    localStorage.setItem('tera.pendingInvite', 'tok')
    api.peekInvitation.mockResolvedValue({ ...valid, status: 'expired' })
    renderPage()
    expect(await screen.findByText('Convite inválido')).toBeInTheDocument()
    await waitFor(() => expect(localStorage.getItem('tera.pendingInvite')).toBeNull())
  })

  it('convite já usado', async () => {
    api.peekInvitation.mockResolvedValue({ ...valid, status: 'used' })
    renderPage()
    expect(await screen.findByText('Convite já usado')).toBeInTheDocument()
  })
})
