import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { domMax, LazyMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MobileMenu } from './MobileNav'

vi.mock('../../lib/supabase/client', () => ({ supabase: { auth: { signOut: vi.fn() } } }))
vi.mock('../../lib/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { email: 'ana@exemplo.com' } } }),
}))
vi.mock('../../lib/org/OrgProvider', () => ({
  useOrg: () => ({
    memberships: [],
    activeMembership: { role: 'owner', organization: { id: 'o1', name: 'Oficina' } },
    setActiveOrgId: vi.fn(),
  }),
}))
vi.mock('../../lib/notifications/useNotifications', () => ({
  useNotifications: () => ({ enabled: false, unread: 0 }),
}))
vi.mock('./NotificationBell', () => ({ UnreadBadge: () => null }))

function menu(open: boolean, wrap: (node: ReactNode) => ReactNode = (node) => node) {
  return (
    <MemoryRouter>
      {wrap(
        <MobileMenu open={open} onClose={vi.fn()} onSearch={vi.fn()} onNotifications={vi.fn()} />,
      )}
    </MemoryRouter>
  )
}
const withMotion = (node: ReactNode) => <LazyMotion features={domMax}>{node}</LazyMotion>
const dialog = () => screen.getByRole('dialog', { hidden: true })

afterEach(cleanup)

describe('MobileMenu', () => {
  it('fechado, não monta o conteúdo', () => {
    render(menu(false))
    expect(dialog()).not.toHaveAttribute('open')
    expect(screen.queryByRole('navigation', { hidden: true })).toBeNull()
  })

  it('sem o motor de animação, abre e fecha na hora', () => {
    const { rerender } = render(menu(true))
    expect(dialog()).toHaveAttribute('open')
    expect(screen.getByRole('link', { name: /clientes/i })).toBeInTheDocument()
    rerender(menu(false))
    expect(dialog()).not.toHaveAttribute('open')
  })

  it('com o motor, o diálogo só fecha depois que o painel termina de sair', async () => {
    const { rerender } = render(menu(true, withMotion))
    expect(dialog()).toHaveAttribute('open')
    rerender(menu(false, withMotion))
    expect(dialog()).toHaveAttribute('open')
    await waitFor(() => expect(dialog()).not.toHaveAttribute('open'))
    expect(screen.queryByRole('navigation', { hidden: true })).toBeNull()
  })

  it('reabrir durante a saída mantém o menu aberto', async () => {
    const { rerender } = render(menu(true, withMotion))
    rerender(menu(false, withMotion))
    rerender(menu(true, withMotion))
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(dialog()).toHaveAttribute('open')
    expect(screen.getByRole('link', { name: /clientes/i })).toBeInTheDocument()
  })
})
