import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EXEMPT_BILLING } from '../../test/billing'
import { useTour } from '../../lib/tour/tourContext'
import { TOUR_VERSION } from '../../lib/tour/tourState'
import { TourProvider } from './TourProvider'

type Bag = Record<string, unknown>
type UpdateUser = (attrs: { data: { tour: { status: string } } }) => Promise<{ error: null }>

const state = vi.hoisted((): { metadata: Bag; org: Bag } => ({ metadata: {}, org: {} }))
const updateUser = vi.hoisted(() => vi.fn<UpdateUser>())

vi.mock('../../lib/supabase/client', () => ({ supabase: { auth: { updateUser } } }))
vi.mock('../../lib/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { user_metadata: state.metadata } }, loading: false }),
}))
vi.mock('../../lib/org/OrgProvider', () => ({
  useOrg: () => ({
    activeMembership: { role: 'owner', organization: state.org },
    memberships: [],
  }),
}))

function TourStatusProbe() {
  const { running } = useTour()
  return <p>{running ? 'tour rodando' : 'tour parado'}</p>
}

function renderProvider({
  metadata = {},
  org = {},
}: {
  metadata?: Record<string, unknown>
  org?: Record<string, unknown>
} = {}) {
  state.metadata = metadata
  state.org = { id: 'org1', name: 'Estúdio', ...EXEMPT_BILLING, ...org }
  updateUser.mockResolvedValue({ error: null })
  return render(
    <MemoryRouter>
      <TourProvider>
        <TourStatusProbe />
      </TourProvider>
    </MemoryRouter>,
  )
}

const welcome = () => screen.queryByRole('dialog', { name: 'Boas-vindas ao Tera' })
const savedStatus = () => updateUser.mock.calls.at(-1)?.[0].data.tour.status

afterEach(() => {
  cleanup()
  updateUser.mockReset()
})

describe('TourProvider', () => {
  it('abre a boas-vindas para quem nunca viu o tour', () => {
    renderProvider()
    expect(welcome()).toBeInTheDocument()
  })

  it('não abre para quem já concluiu', () => {
    renderProvider({
      metadata: {
        tour: { status: 'completed', at: '2026-12-01T00:00:00Z', version: TOUR_VERSION },
      },
    })
    expect(welcome()).not.toBeInTheDocument()
  })

  it('não abre com o app bloqueado pela assinatura', () => {
    renderProvider({ org: { billing_exempt: false, subscription_status: 'canceled' } })
    expect(welcome()).not.toBeInTheDocument()
  })

  it('"Agora não" adia e grava no usuário', async () => {
    renderProvider()
    await userEvent.click(screen.getByRole('button', { name: 'Agora não' }))
    expect(welcome()).not.toBeInTheDocument()
    await waitFor(() => expect(savedStatus()).toBe('snoozed'))
  })

  it('"Pular" grava que o usuário pulou', async () => {
    renderProvider()
    await userEvent.click(screen.getByRole('button', { name: 'Pular, já conheço o Tera' }))
    await waitFor(() => expect(savedStatus()).toBe('skipped'))
  })

  it('"Começar tour" fecha a boas-vindas e inicia o tour', async () => {
    renderProvider()
    await userEvent.click(screen.getByRole('button', { name: /Começar tour/ }))
    expect(welcome()).not.toBeInTheDocument()
    expect(screen.getByText('tour rodando')).toBeInTheDocument()
  })
})
