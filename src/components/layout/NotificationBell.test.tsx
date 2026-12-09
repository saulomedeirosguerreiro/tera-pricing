import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppNotification } from '../../lib/api/notifications'
import { NotificationBell } from './NotificationBell'

const api = vi.hoisted(() => ({
  listNotifications: vi.fn(),
  countUnreadNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}))
const org = vi.hoisted(() => ({ role: 'owner' }))

vi.mock('../../lib/org/OrgProvider', () => ({
  useOrg: () => ({ activeMembership: { role: org.role, organization: { id: 'org1' } } }),
}))
vi.mock('../../lib/api/notifications', async (orig) => ({
  ...(await orig<typeof import('../../lib/api/notifications')>()),
  ...api,
}))

function notification(patch: Partial<AppNotification>): AppNotification {
  return {
    id: 'n1',
    organization_id: 'org1',
    user_id: 'u1',
    kind: 'entry_due',
    reminder_id: 'r1',
    title: 'Conta a pagar vence hoje',
    body: 'Imobiliária · Aluguel · R$ 1.500,00',
    link: '/finance?tab=entries&entry=e1',
    read_at: null,
    created_at: new Date().toISOString(),
    ...patch,
  }
}

function renderBell() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <NotificationBell /> },
      { path: '/finance', element: <p>financeiro</p> },
    ],
    { initialEntries: ['/'] },
  )
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

beforeEach(() => {
  org.role = 'owner'
  api.listNotifications.mockResolvedValue([
    notification({}),
    notification({
      id: 'n2',
      title: 'Conta a receber vence hoje',
      body: 'Cliente A · R$ 600,00',
      link: '/finance?tab=entries&entry=e2',
      read_at: '2026-12-08T12:00:00Z',
    }),
  ])
  api.countUnreadNotifications.mockResolvedValue(1)
  api.markNotificationRead.mockResolvedValue(undefined)
  api.markAllNotificationsRead.mockResolvedValue(undefined)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('NotificationBell', () => {
  it('mostra o contador de não lidas', async () => {
    renderBell()
    const bell = await screen.findByRole('button', { name: 'Notificações, 1 não lida' })
    expect(within(bell).getByText('1')).toBeInTheDocument()
  })

  it('acima de nove mostra 9+', async () => {
    api.countUnreadNotifications.mockResolvedValue(12)
    renderBell()
    const bell = await screen.findByRole('button', { name: 'Notificações, 12 não lidas' })
    expect(within(bell).getByText('9+')).toBeInTheDocument()
  })

  it('sem não lidas, sem contador', async () => {
    api.countUnreadNotifications.mockResolvedValue(0)
    renderBell()
    await waitFor(() => expect(api.countUnreadNotifications).toHaveBeenCalled())
    const bell = screen.getByRole('button', { name: 'Notificações' })
    expect(bell.textContent).toBe('')
  })

  it('lista as notificações e distingue as não lidas', async () => {
    renderBell()
    await userEvent.click(await screen.findByRole('button', { name: /Notificações/ }))
    const panel = screen.getByRole('dialog', { name: 'Notificações' })
    expect(await within(panel).findByText('Conta a pagar vence hoje')).toBeInTheDocument()
    expect(within(panel).getByText('Conta a receber vence hoje')).toBeInTheDocument()
    expect(within(panel).getAllByText('Não lida')).toHaveLength(1)
  })

  it('abrir uma não lida marca como lida e vai para a conta', async () => {
    const router = renderBell()
    await userEvent.click(await screen.findByRole('button', { name: /Notificações/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Conta a pagar vence hoje/ }))
    expect(api.markNotificationRead).toHaveBeenCalledWith('n1')
    expect(router.state.location.pathname).toBe('/finance')
    expect(router.state.location.search).toBe('?tab=entries&entry=e1')
  })

  it('abrir uma já lida não marca de novo', async () => {
    renderBell()
    await userEvent.click(await screen.findByRole('button', { name: /Notificações/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Conta a receber vence hoje/ }))
    expect(api.markNotificationRead).not.toHaveBeenCalled()
  })

  it('marca todas como lidas', async () => {
    renderBell()
    await userEvent.click(await screen.findByRole('button', { name: /Notificações/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar todas como lidas' }))
    expect(api.markAllNotificationsRead).toHaveBeenCalledWith('org1')
  })

  it('sem notificações explica quando aparecem', async () => {
    api.listNotifications.mockResolvedValue([])
    api.countUnreadNotifications.mockResolvedValue(0)
    renderBell()
    await userEvent.click(await screen.findByRole('button', { name: 'Notificações' }))
    expect(await screen.findByText('Nenhuma notificação')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Marcar todas como lidas' })).toBeNull()
  })

  it('Esc fecha o painel', async () => {
    renderBell()
    await userEvent.click(await screen.findByRole('button', { name: /Notificações/ }))
    expect(screen.getByRole('dialog', { name: 'Notificações' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Notificações' })).toBeNull()
  })

  it('operador não vê o sino', () => {
    org.role = 'operator'
    renderBell()
    expect(screen.queryByRole('button', { name: /Notificações/ })).toBeNull()
    expect(api.countUnreadNotifications).not.toHaveBeenCalled()
  })
})
