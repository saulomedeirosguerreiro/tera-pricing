import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BillingStatus } from '../../lib/api/billing'
import BillingPage from './BillingPage'

const state = vi.hoisted(() => ({ role: 'owner' }))
const api = vi.hoisted(() => ({
  getBillingStatus: vi.fn(),
  startCheckout: vi.fn(),
  openBillingPortal: vi.fn(),
  syncBilling: vi.fn(),
  goTo: vi.fn(),
}))
const refetch = vi.hoisted(() => vi.fn())
const track = vi.hoisted(() => vi.fn())
vi.mock('../../lib/analytics/ga', () => ({ track }))
const navigate = vi.hoisted(() => vi.fn())

vi.mock('../../lib/org/OrgProvider', () => ({
  useOrg: () => ({
    activeMembership: { role: state.role, organization: { id: 'org1', name: 'Estúdio 3D' } },
    refetch,
  }),
}))
vi.mock('../../lib/api/billing', async (orig) => ({ ...(await orig<object>()), ...api }))
vi.mock('react-router', async (orig) => ({
  ...(await orig<object>()),
  useNavigate: () => navigate,
}))

const status = (over: Partial<BillingStatus> = {}): BillingStatus => ({
  status: 'none',
  exempt: false,
  has_access: false,
  plan_interval: null,
  plan_amount: null,
  trial_ends_at: null,
  trial_days_left: null,
  current_period_end: null,
  cancel_at_period_end: false,
  next_charge_at: null,
  next_charge_amount: null,
  past_due_since: null,
  card_brand: null,
  card_last4: null,
  trial_eligible: true,
  has_customer: false,
  ...over,
})

function renderPage(path = '/billing') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <BillingPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  state.role = 'owner'
  refetch.mockResolvedValue(undefined)
  sessionStorage.clear()
  api.startCheckout.mockResolvedValue('https://checkout.stripe.com/c/pay/cs_test')
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('BillingPage', () => {
  it('planos com teste grátis: mensal/anual e checkout do período escolhido', async () => {
    api.getBillingStatus.mockResolvedValue(status())
    renderPage()
    expect(
      await screen.findByRole('heading', { name: 'Comece com 7 dias grátis' }),
    ).toBeInTheDocument()
    // Empresa recém-criada: a tela confirma a criação e fecha o fluxo do cadastro.
    expect(screen.getByText(/Empresa Estúdio 3D criada/)).toBeInTheDocument()
    expect(screen.getByText(/Último passo: escolha o plano/)).toBeInTheDocument()
    expect(screen.getAllByText(/29,90/).length).toBeGreaterThan(0)

    const user = userEvent.setup()
    await user.click(screen.getByRole('radio', { name: /Anual/ }))
    expect(screen.getAllByText(/300,00/).length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Começar 7 dias grátis' }))
    await waitFor(() =>
      expect(api.goTo).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test'),
    )
    expect(api.startCheckout).toHaveBeenCalledWith('org1', 'year')
    expect(track).toHaveBeenCalledWith('begin_checkout', {
      plan: 'year',
      value: 300,
      currency: 'BRL',
    })
  })

  it('quem acabou de criar a empresa não tem atalho para entrar no app', async () => {
    api.getBillingStatus.mockResolvedValue(status())
    renderPage()
    await screen.findByRole('heading', { name: 'Comece com 7 dias grátis' })
    expect(screen.queryByRole('link', { name: 'Abrir o Tera' })).not.toBeInTheDocument()
  })

  it('quem já foi assinante continua podendo abrir o app para exportar', async () => {
    api.getBillingStatus.mockResolvedValue(
      status({ status: 'canceled', trial_eligible: false, has_customer: true }),
    )
    renderPage()
    expect(await screen.findByRole('link', { name: 'Abrir o Tera' })).toHaveAttribute('href', '/')
    expect(screen.queryByText(/Empresa Estúdio 3D criada/)).not.toBeInTheDocument()
  })

  it('o cabeçalho tem a marca e a saída', async () => {
    api.getBillingStatus.mockResolvedValue(status())
    renderPage()
    expect(await screen.findByText('tera')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Sair/ })).toBeInTheDocument()
  })

  it('sem direito a teste (já usou): botão Assinar e cobrança imediata', async () => {
    api.getBillingStatus.mockResolvedValue(
      status({ status: 'canceled', trial_eligible: false, has_customer: true }),
    )
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Assine o Tera' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Assinar' })).toBeInTheDocument()
    expect(screen.getByText(/Cobrança hoje e automática a cada mês/)).toBeInTheDocument()
  })

  it('erro do checkout aparece em português', async () => {
    const { BillingError } = await import('../../lib/api/billing')
    api.getBillingStatus.mockResolvedValue(status())
    api.startCheckout.mockRejectedValue(new BillingError('A empresa já tem uma assinatura.'))
    renderPage()
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Começar 7 dias grátis' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('A empresa já tem uma assinatura.')
  })

  it('volta do checkout: espera a confirmação e entra no app', async () => {
    api.getBillingStatus
      .mockResolvedValueOnce(status())
      .mockResolvedValue(status({ status: 'trialing', has_access: true }))
    renderPage('/billing?checkout=ok')
    expect(
      await screen.findByRole('heading', { name: 'Confirmando sua assinatura' }),
    ).toBeInTheDocument()
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/', { replace: true }), {
      timeout: 5000,
    })
    expect(refetch).toHaveBeenCalled()
    // Teste grátis: a assinatura conta, mas ainda sem receita.
    const purchases = track.mock.calls.filter(([event]) => event === 'purchase')
    expect(purchases).toEqual([
      ['purchase', { plan: 'month', value: 0, currency: 'BRL', trial: true }],
    ])
  })

  it('se o webhook falhar, dá para conferir no Stripe e entrar', async () => {
    // Volta do Checkout sem acesso; depois da sincronização manual, com acesso.
    api.getBillingStatus
      .mockResolvedValueOnce(status({ status: 'none' }))
      .mockResolvedValue(status({ status: 'trialing', has_access: true, has_customer: true }))
    api.syncBilling.mockResolvedValue(true)
    renderPage('/billing?checkout=ok')

    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Verificar agora' }))
    await waitFor(() => expect(api.syncBilling).toHaveBeenCalledWith('org1'))
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/', { replace: true }), {
      timeout: 5000,
    })
  })

  it('operador não assina', async () => {
    state.role = 'operator'
    api.getBillingStatus.mockResolvedValue(status())
    renderPage()
    expect(
      await screen.findByText(/Só o proprietário ou um admin pode assinar/),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /grátis|Assinar/ })).not.toBeInTheDocument()
  })

  it('empresa isenta não precisa assinar', async () => {
    api.getBillingStatus.mockResolvedValue(status({ exempt: true, has_access: true }))
    renderPage()
    expect(
      await screen.findByRole('heading', { name: 'Sua empresa tem acesso liberado' }),
    ).toBeInTheDocument()
  })
})
