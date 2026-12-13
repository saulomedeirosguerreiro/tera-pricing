import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EXEMPT_BILLING } from '../../test/billing'
import { BillingBanner, BlockedModal } from './BillingGate'

type GateState = {
  role: string
  org: Record<string, unknown>
  others: { organizationId: string; organization: { name: string } }[]
}
const state = vi.hoisted((): GateState => ({ role: 'owner', org: {}, others: [] }))
const api = vi.hoisted(() => ({ openBillingPortal: vi.fn(), goTo: vi.fn(), syncBilling: vi.fn() }))
const signOut = vi.hoisted(() => vi.fn())
const refetchOrgs = vi.hoisted(() => vi.fn())
const navigate = vi.hoisted(() => vi.fn())

vi.mock('../../lib/org/OrgProvider', () => ({
  useOrg: () => ({
    activeMembership: { role: state.role, organization: state.org },
    memberships: [{ organizationId: 'org1' }, ...state.others],
    setActiveOrgId: vi.fn(),
    refetch: refetchOrgs,
  }),
}))
vi.mock('../../lib/supabase/client', () => ({ supabase: { auth: { signOut } } }))
vi.mock('../../lib/api/billing', async (orig) => ({ ...(await orig<object>()), ...api }))
vi.mock('react-router', async (orig) => ({
  ...(await orig<object>()),
  useNavigate: () => navigate,
}))

function setOrg(over: Record<string, unknown>) {
  state.org = { id: 'org1', name: 'Estúdio 3D', ...EXEMPT_BILLING, billing_exempt: false, ...over }
}

function renderGate() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <BillingBanner />
        <BlockedModal />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  state.role = 'owner'
  state.others = []
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-09T15:00:00Z'))
  api.openBillingPortal.mockResolvedValue('https://billing.stripe.com/p/session')
  api.syncBilling.mockResolvedValue(false)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('BillingBanner', () => {
  it('teste grátis: dias, data, valor e cartão final', () => {
    setOrg({
      subscription_status: 'trialing',
      trial_ends_at: '2026-12-12T15:00:00Z',
      plan_amount: 4990,
      plan_interval: 'month',
      card_last4: '4242',
    })
    renderGate()
    expect(screen.getByRole('status')).toHaveTextContent(
      /Teste grátis: faltam 3 dias\. Em 12\/12\/2026 será cobrado R\$\s49,90 no cartão final 4242\./,
    )
    expect(screen.getByRole('link', { name: 'Gerenciar assinatura' })).toHaveAttribute(
      'href',
      '/settings?tab=billing',
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('cancelamento agendado no teste: avisa e não bloqueia antes da hora', () => {
    setOrg({
      subscription_status: 'trialing',
      trial_ends_at: '2026-12-19T15:00:00Z',
      cancel_at_period_end: true,
    })
    renderGate()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Teste grátis até 19/12/2026. A assinatura foi cancelada e nada será cobrado.',
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('operador não vê o banner do teste', () => {
    state.role = 'operator'
    setOrg({ subscription_status: 'trialing', trial_ends_at: '2026-12-12T15:00:00Z' })
    renderGate()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('pagamento recusado: avisa e abre o portal para trocar o cartão', async () => {
    setOrg({ subscription_status: 'past_due', past_due_since: '2026-12-08T15:00:00Z' })
    renderGate()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Não conseguimos cobrar seu cartão. Atualize para evitar o bloqueio (em 6 dias).',
    )
    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(screen.getByRole('button', { name: 'Atualizar cartão' }))
    await waitFor(() =>
      expect(api.goTo).toHaveBeenCalledWith('https://billing.stripe.com/p/session'),
    )
    // Sem flow: abre o menu do portal (o flow 'cancel' é só do botão de cancelar).
    expect(api.openBillingPortal).toHaveBeenCalledWith('org1', undefined)
  })

  it('isenta: nada aparece', () => {
    setOrg({ billing_exempt: true })
    renderGate()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('BlockedModal', () => {
  it('sem assinatura: modal que não fecha com Esc, com assinar e exportar', async () => {
    setOrg({ subscription_status: 'none' })
    renderGate()
    const dialog = screen.getByRole('dialog', { name: 'Comece a precificar com o Tera' })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await user.keyboard('{Escape}')
    expect(dialog).toBeInTheDocument()

    // A empresa ainda não usou o teste, então o convite é o do teste grátis.
    await user.click(screen.getByRole('button', { name: 'Começar 7 dias grátis' }))
    expect(navigate).toHaveBeenCalledWith('/billing')

    await user.click(screen.getByRole('button', { name: /Exportar meus dados/ }))
    expect(screen.getByRole('button', { name: /Orçamentos e pedidos/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Contas a pagar e a receber/ })).toBeInTheDocument()
  })

  it('não tem como fechar: sem X no cabeçalho e clique no fundo não fecha', async () => {
    setOrg({ subscription_status: 'none' })
    renderGate()
    const dialog = screen.getByRole('dialog', { name: 'Comece a precificar com o Tera' })
    expect(within(dialog).queryByRole('button', { name: 'Fechar' })).not.toBeInTheDocument()
    // Clicar no fundo escurecido (o próprio <dialog>) também não fecha.
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(dialog)
    expect(
      screen.getByRole('dialog', { name: 'Comece a precificar com o Tera' }),
    ).toBeInTheDocument()
  })

  it('o convite mostra preço, vantagens e a promessa de que os dados continuam', () => {
    setOrg({ subscription_status: 'canceled', plan_interval: 'month', plan_amount: 4990 })
    renderGate()
    const dialog = screen.getByRole('dialog', { name: 'Volte a criar e editar no Tera' })
    expect(within(dialog).getByText('Assinatura cancelada')).toBeInTheDocument()
    expect(within(dialog).getByText(/49,90/)).toBeInTheDocument()
    expect(within(dialog).getByText(/PDF do orçamento com a sua marca/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Nada foi apagado/)).toBeInTheDocument()
  })

  it('carência vencida: atualizar cartão no portal', () => {
    setOrg({
      subscription_status: 'past_due',
      past_due_since: '2026-12-01T15:00:00Z',
      stripe_customer_id: 'cus_1',
    })
    renderGate()
    expect(
      screen.getByRole('dialog', { name: 'Atualize o cartão e siga de onde parou' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Atualizar cartão' })).toBeInTheDocument()
  })

  it('cancelada: sair da conta e chegar ao portal sem assinar de novo', async () => {
    setOrg({ subscription_status: 'canceled', stripe_customer_id: 'cus_1' })
    renderGate()
    const dialog = screen.getByRole('dialog', { name: 'Volte a criar e editar no Tera' })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

    await user.click(within(dialog).getByRole('button', { name: 'Gerenciar assinatura' }))
    await waitFor(() => expect(api.openBillingPortal).toHaveBeenCalledWith('org1', undefined))

    await user.click(within(dialog).getByRole('button', { name: 'Sair da conta' }))
    expect(signOut).toHaveBeenCalled()
  })

  it('portal recusado: confere a assinatura em vez de insistir no botão', async () => {
    setOrg({
      subscription_status: 'past_due',
      past_due_since: '2026-12-01T15:00:00Z',
      stripe_customer_id: 'cus_1',
    })
    api.openBillingPortal.mockRejectedValueOnce(new Error('falhou'))
    renderGate()
    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(screen.getByRole('button', { name: 'Atualizar cartão' }))
    await waitFor(() => expect(api.syncBilling).toHaveBeenCalledWith('org1'))
    expect(refetchOrgs).toHaveBeenCalled()
  })

  it('operador: pede ao proprietário e só exporta o que pode ver', async () => {
    state.role = 'operator'
    state.others = [{ organizationId: 'org2', organization: { name: 'Outra empresa' } }]
    setOrg({ subscription_status: 'canceled' })
    renderGate()
    expect(
      screen.getByText(/Peça ao proprietário da empresa para regularizar a assinatura/),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Começar|Assinar/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Outra empresa' })).toBeInTheDocument()
    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(screen.getByRole('button', { name: /Exportar meus dados/ }))
    expect(screen.queryByRole('button', { name: /Contas a pagar/ })).not.toBeInTheDocument()
  })
})
