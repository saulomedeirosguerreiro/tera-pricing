import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TeamSection } from './TeamSection'

const me = vi.hoisted(() => ({ role: 'owner' }))
const api = vi.hoisted(() => ({
  listMembers: vi.fn(),
  listPendingInvitations: vi.fn(),
  createInvitation: vi.fn(),
  revokeInvitation: vi.fn(),
  updateMemberRole: vi.fn(),
  removeMember: vi.fn(),
}))

vi.mock('../../lib/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'u-me' } } }),
}))
vi.mock('../../lib/org/OrgProvider', () => ({
  useOrg: () => ({ activeMembership: { role: me.role, organization: { name: 'Tera 3D' } } }),
}))
vi.mock('../../lib/api/members', async (orig) => ({ ...(await orig<object>()), ...api }))

const member = (userId: string, email: string, role: string) => ({
  membershipId: `m-${userId}`,
  userId,
  email,
  role,
  createdAt: '2026-12-01T00:00:00Z',
})

function renderSection() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <TeamSection orgId="org1" canManage />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  me.role = 'owner'
  api.listMembers.mockResolvedValue([
    member('u-me', 'eu@x.com', 'owner'),
    member('u-socio', 'socio@x.com', 'owner'),
    member('u-ana', 'ana@x.com', 'operator'),
  ])
  api.listPendingInvitations.mockResolvedValue([
    { id: 'i1', email: 'bia@x.com', role: 'admin', expiresAt: '2000-01-01T00:00:00Z' },
  ])
  api.createInvitation.mockResolvedValue('novo-token')
  api.revokeInvitation.mockResolvedValue(undefined)
  api.updateMemberRole.mockResolvedValue(undefined)
  api.removeMember.mockResolvedValue(undefined)
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('TeamSection', () => {
  it('owner troca o papel e remove; não mexe em si mesmo', async () => {
    renderSection()
    const select = await screen.findByLabelText('Papel de ana@x.com')
    await userEvent.selectOptions(select, 'admin')
    expect(api.updateMemberRole).toHaveBeenCalledWith('m-u-ana', 'admin')

    await userEvent.click(screen.getByRole('button', { name: 'Remover ana@x.com' }))
    expect(api.removeMember).toHaveBeenCalledWith('m-u-ana')

    expect(screen.queryByLabelText('Papel de eu@x.com')).not.toBeInTheDocument()
    expect(screen.getByText('(você)')).toBeInTheDocument()
  })

  it('admin não vê ações em proprietários nem a opção Proprietário', async () => {
    me.role = 'admin'
    renderSection()
    const select = await screen.findByLabelText('Papel de ana@x.com')
    expect(within(select).queryByRole('option', { name: 'Proprietário' })).toBeNull()
    expect(screen.queryByLabelText('Papel de socio@x.com')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remover socio@x.com' })).not.toBeInTheDocument()
  })

  it('convite pendente: vencido, gerar novo link com WhatsApp/e-mail, cancelar', async () => {
    renderSection()
    const pending = await screen.findByRole('region', { name: 'Convites pendentes' })
    expect(within(pending).getByText('bia@x.com')).toBeInTheDocument()
    expect(within(pending).getByText('Vencido')).toBeInTheDocument()

    await userEvent.click(within(pending).getByRole('button', { name: 'Gerar novo link' }))
    expect(api.createInvitation).toHaveBeenCalledWith('org1', 'bia@x.com', 'admin')
    const whatsapp = await screen.findByRole('link', { name: /Enviar pelo WhatsApp/ })
    expect(decodeURIComponent(whatsapp.getAttribute('href')!)).toContain(
      `Tera 3D na Tera Pricing. Acesse: ${window.location.origin}/invite/novo-token`,
    )
    expect(screen.getByRole('link', { name: /Enviar por e-mail/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/^mailto:bia@x\.com\?subject=/),
    )

    await userEvent.click(
      within(pending).getByRole('button', { name: 'Cancelar convite de bia@x.com' }),
    )
    await waitFor(() => expect(api.revokeInvitation).toHaveBeenCalledWith('i1'))
  })

  it('erro do banco aparece em português', async () => {
    api.removeMember.mockRejectedValue(new Error('organization must keep at least one owner'))
    renderSection()
    await userEvent.click(await screen.findByRole('button', { name: 'Remover socio@x.com' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A empresa precisa ter ao menos um proprietário.',
    )
  })

  it('novo convite pelo formulário mostra os botões de compartilhar', async () => {
    renderSection()
    await userEvent.click(await screen.findByRole('button', { name: /Convidar pessoa/ }))
    await userEvent.type(screen.getByLabelText('E-mail'), 'Novo@X.com')
    await userEvent.click(screen.getByRole('button', { name: 'Gerar convite' }))
    expect(api.createInvitation).toHaveBeenCalledWith('org1', 'Novo@X.com', 'operator')
    expect(await screen.findByText('novo@x.com')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Copiar link/ })).toBeInTheDocument()
  })
})
