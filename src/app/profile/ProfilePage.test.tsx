import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfirmProvider } from '../../components/ui/ConfirmDialog'
import ProfilePage from './ProfilePage'

const api = vi.hoisted(() => ({ getBillingStatus: vi.fn(), openBillingPortal: vi.fn() }))
const openWindow = vi.hoisted(() => vi.fn())

vi.mock('../../lib/api/billing', async (orig) => ({ ...(await orig<object>()), ...api }))
vi.mock('../../lib/supabase/client', () => ({ supabase: { auth: { signOut: vi.fn() } } }))
vi.mock('../../lib/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { email: 'ana@exemplo.com' } } }),
}))
vi.mock('../../lib/org/OrgProvider', () => ({
  useOrg: () => ({
    memberships: [],
    activeMembership: { role: 'owner', organization: { id: 'org1', name: 'Oficina' } },
    setActiveOrgId: vi.fn(),
  }),
}))

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ConfirmProvider>
          <ProfilePage />
        </ConfirmProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  api.getBillingStatus.mockResolvedValue(null)
  vi.stubGlobal('open', openWindow)
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('ProfilePage', () => {
  it('mostra quem está logado e a empresa ativa', async () => {
    renderPage()
    expect(screen.getByText('ana@exemplo.com')).toBeInTheDocument()
    expect(await screen.findByText('Oficina')).toBeInTheDocument()
  })

  it('pedir exclusão: confirma e abre o WhatsApp com o pedido escrito', async () => {
    renderPage()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Pedir exclusão da conta/ }))

    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/não tem volta/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Abrir o WhatsApp' }))

    await waitFor(() => expect(openWindow).toHaveBeenCalled())
    const url = openWindow.mock.calls[0][0] as string
    expect(url).toContain('wa.me/5585991041549')
    expect(decodeURIComponent(url)).toContain('ana@exemplo.com')
    expect(decodeURIComponent(url)).toContain('Oficina')
  })

  it('desistir do pedido não abre nada', async () => {
    renderPage()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Pedir exclusão da conta/ }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(openWindow).not.toHaveBeenCalled()
  })
})
