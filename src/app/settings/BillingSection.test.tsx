import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BillingStatus } from '../../lib/api/billing'
import { ConfirmProvider } from '../../components/ui/ConfirmDialog'
import { BillingSection } from './BillingSection'

const api = vi.hoisted(() => ({
  getBillingStatus: vi.fn(),
  openBillingPortal: vi.fn(),
  goTo: vi.fn(),
  syncBilling: vi.fn(),
}))
const refetchOrgs = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api/billing', async (orig) => ({ ...(await orig<object>()), ...api }))
vi.mock('../../lib/org/OrgProvider', () => ({
  useOrg: () => ({ activeMembership: null, memberships: [], refetch: refetchOrgs }),
}))

const base: BillingStatus = {
  status: 'trialing',
  exempt: false,
  has_access: true,
  plan_interval: 'year',
  plan_amount: 39990,
  trial_ends_at: '2026-12-16T15:00:00Z',
  trial_days_left: 7,
  current_period_end: '2026-12-16T15:00:00Z',
  cancel_at_period_end: false,
  next_charge_at: '2026-12-16T15:00:00Z',
  next_charge_amount: 39990,
  past_due_since: null,
  card_brand: 'visa',
  card_last4: '4242',
  trial_eligible: false,
  has_customer: true,
}

function renderSection(path = '/settings?tab=billing') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <ConfirmProvider>
          <BillingSection orgId="org1" />
        </ConfirmProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('BillingSection', () => {
  it('teste grátis: plano, próxima cobrança, cartão e portal', async () => {
    api.getBillingStatus.mockResolvedValue(base)
    api.openBillingPortal.mockResolvedValue('https://billing.stripe.com/p/session')
    renderSection()
    expect((await screen.findAllByText('Teste grátis')).length).toBe(2)
    expect(screen.getByText(/Anual · R\$\s399,90\/ano/)).toBeInTheDocument()
    expect(screen.getByText('até 16/12/2026 (faltam 7 dias)')).toBeInTheDocument()
    expect(screen.getByText(/16\/12\/2026 · R\$\s399,90/)).toBeInTheDocument()
    expect(screen.getByText('VISA final 4242')).toBeInTheDocument()
    // O botão de conferir não explica sozinho o que faz: a ajuda do card diz quando usá-lo.
    expect(
      screen.getByText(/esta tela ainda mostra o de antes, use “Verificar agora”/),
    ).toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: 'Gerenciar assinatura' }))
    await waitFor(() =>
      expect(api.goTo).toHaveBeenCalledWith('https://billing.stripe.com/p/session'),
    )
  })

  it('cancelar assinatura: avisa o que muda e abre o portal na tela de cancelamento', async () => {
    api.getBillingStatus.mockResolvedValue({ ...base, status: 'active' })
    api.openBillingPortal.mockResolvedValue('https://billing.stripe.com/p/session')
    renderSection()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Cancelar assinatura' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/acesso até 16\/12\/2026/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar assinatura' }))
    await waitFor(() => expect(api.openBillingPortal).toHaveBeenCalledWith('org1', 'cancel'))
    await waitFor(() => expect(api.goTo).toHaveBeenCalled())
  })

  it('cancelada no fim do período: mostra até quando tem acesso, sem próxima cobrança', async () => {
    api.getBillingStatus.mockResolvedValue({
      ...base,
      status: 'active',
      cancel_at_period_end: true,
      next_charge_at: null,
      next_charge_amount: null,
      current_period_end: '2027-12-16T15:00:00Z',
    })
    renderSection()
    expect(await screen.findByText('acesso até 16/12/2027, sem nova cobrança')).toBeInTheDocument()
    expect(screen.queryByText('Próxima cobrança')).not.toBeInTheDocument()
    // Já cancelada: nada de oferecer cancelar de novo; reativar é pelo portal.
    expect(screen.queryByRole('button', { name: 'Cancelar assinatura' })).not.toBeInTheDocument()
  })

  it('volta do portal: confere no Stripe e mostra o cancelamento sem esperar o webhook', async () => {
    api.getBillingStatus.mockResolvedValueOnce(base).mockResolvedValue({
      ...base,
      cancel_at_period_end: true,
      next_charge_at: null,
      next_charge_amount: null,
    })
    api.syncBilling.mockResolvedValue(true)
    renderSection('/settings?tab=billing&portal=ok')

    await waitFor(() => expect(api.syncBilling).toHaveBeenCalledWith('org1'))
    expect(api.syncBilling).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('acesso até 16/12/2026, sem nova cobrança')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancelar assinatura' })).not.toBeInTheDocument()
  })

  it('cancelamento já agendado: mostra o motivo em vez de erro genérico', async () => {
    const { BillingError } = await import('../../lib/api/billing')
    api.getBillingStatus.mockResolvedValue(base)
    api.openBillingPortal.mockRejectedValue(
      new BillingError('O cancelamento já está agendado e não haverá nova cobrança.'),
    )
    api.syncBilling.mockResolvedValue(true)
    renderSection()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Cancelar assinatura' }))
    const confirmDialog = await screen.findByRole('alertdialog')
    await user.click(within(confirmDialog).getByRole('button', { name: 'Cancelar assinatura' }))

    expect(
      await screen.findByText('O cancelamento já está agendado e não haverá nova cobrança.'),
    ).toBeInTheDocument()
    await waitFor(() => expect(api.syncBilling).toHaveBeenCalledWith('org1'))
  })

  it('sem assinatura: escolher plano', async () => {
    api.getBillingStatus.mockResolvedValue({
      ...base,
      status: 'none',
      has_access: false,
      has_customer: false,
      plan_interval: null,
      plan_amount: null,
      trial_ends_at: null,
      next_charge_at: null,
      next_charge_amount: null,
      card_last4: null,
    })
    renderSection()
    expect(await screen.findByRole('button', { name: 'Escolher plano' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Gerenciar assinatura' })).not.toBeInTheDocument()
  })

  it('isenta: acesso liberado, sem botões de cobrança', async () => {
    api.getBillingStatus.mockResolvedValue({ ...base, exempt: true, status: 'none' })
    renderSection()
    expect(await screen.findByText('Liberada')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Gerenciar assinatura' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Verificar agora' })).not.toBeInTheDocument()
    expect(screen.queryByText(/use “Verificar agora”/)).not.toBeInTheDocument()
  })
})
