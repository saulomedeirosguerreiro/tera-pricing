import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Quote } from '../../lib/api/quotes'
import { setViewport } from '../../test/viewport'
import CommissionsPage from './CommissionsPage'

const org = vi.hoisted(() => ({ role: 'owner' }))
const api = vi.hoisted(() => ({
  listQuotes: vi.fn(),
  listSellers: vi.fn(),
  listQuoteItemTotalsByQuote: vi.fn(),
  markCommissionsPaid: vi.fn(),
}))

vi.mock('../../lib/org/OrgProvider', () => ({
  useOrg: () => ({
    activeMembership: {
      role: org.role,
      organization: { id: 'org1', default_model_rate: 80 },
    },
  }),
}))
vi.mock('../../lib/api/quotes', async (orig) => ({
  ...(await orig<object>()),
  listQuotes: api.listQuotes,
  listQuoteItemTotalsByQuote: api.listQuoteItemTotalsByQuote,
}))
vi.mock('../../lib/api/sellers', () => ({ listSellers: api.listSellers }))
vi.mock('../../lib/api/commissions', () => ({ markCommissionsPaid: api.markCommissionsPaid }))
vi.mock('../../lib/api/finance', () => ({
  financeKeys: { accounts: (id: string) => ['finance-accounts', id] },
  invalidateFinance: vi.fn().mockResolvedValue(undefined),
  listAccounts: vi
    .fn()
    .mockResolvedValue([
      { id: 'acc1', name: 'Caixa Principal', is_default: true, archived_at: null },
    ]),
}))

let seq = 0
const order = (over: Partial<Quote>) =>
  ({
    id: `q${++seq}`,
    sequence_year: 2026,
    sequence_number: seq,
    doc_type: 'order',
    status: 'accepted',
    client_name_snapshot: `Cliente ${seq}`,
    seller_id: 'ana',
    seller_name_snapshot: 'Ana',
    commission_rate: 10,
    commission_status: 'pending',
    commission_base: 1000,
    commission_amount: 100,
    commission_paid_at: null,
    sold_at: '2026-12-03T15:00:00Z',
    modeling_on: false,
    modeling_mode: 'hours',
    modeling_hours: 0,
    modeling_rate: null,
    modeling_fixed: 0,
    discount_kind: null,
    discount_value: null,
    ...over,
  }) as Quote

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <CommissionsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  seq = 0
  org.role = 'owner'
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 7, 10))
  api.listSellers.mockResolvedValue([
    { id: 'ana', name: 'Ana', pix_key: 'ana@pix.com' },
    { id: 'bia', name: 'Bia', pix_key: null },
  ])
  api.listQuoteItemTotalsByQuote.mockResolvedValue({})
  api.markCommissionsPaid.mockResolvedValue(2)
  api.listQuotes.mockResolvedValue([
    order({}),
    order({ commission_base: 500, commission_amount: 40, commission_rate: 8 }),
    order({
      seller_id: 'bia',
      commission_status: 'paid',
      commission_paid_at: '2026-12-05',
      commission_base: 300,
      commission_amount: 21,
      commission_rate: 7,
    }),
    order({ status: 'cancelled', commission_status: 'cancelled', commission_amount: 70 }),
    order({ sold_at: '2026-10-10T12:00:00Z' }), // fora do mês
    order({ doc_type: 'quote', commission_status: null, sold_at: null }),
  ])
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('CommissionsPage', () => {
  it('totais do mês: vendido, comissão, paga e a pagar (canceladas fora)', async () => {
    renderPage()
    const kpis = await screen.findByRole('region', { name: 'Totais do período' })
    expect(within(kpis).getByText('Total vendido').nextSibling).toHaveTextContent('R$ 1.800,00')
    expect(within(kpis).getByText('Comissão total').nextSibling).toHaveTextContent('R$ 161,00')
    expect(within(kpis).getByText('Paga').nextSibling).toHaveTextContent('R$ 21,00')
    expect(within(kpis).getByText('A pagar').nextSibling).toHaveTextContent('R$ 140,00')
    expect(within(kpis).getByText(/1 pedido cancelado/)).toBeInTheDocument()
  })

  it('paga em lote as pendentes selecionadas, com a data', async () => {
    renderPage()
    await screen.findByRole('region', { name: 'Totais do período' })
    await userEvent.click(screen.getByRole('button', { name: 'Selecionar a pagar' }))
    const bar = screen.getByRole('region', { name: 'Pagamento em lote' })
    expect(bar).toHaveTextContent('2 comissões selecionadas · R$ 140,00')
    await userEvent.click(within(bar).getByRole('button', { name: 'Marcar 2 como pagas' }))
    await waitFor(() =>
      expect(api.markCommissionsPaid).toHaveBeenCalledWith(['q1', 'q2'], '2026-12-07', 'acc1'),
    )
    expect(await screen.findByText('2 comissões marcadas como pagas.')).toBeInTheDocument()
  })

  it('no celular troca as tabelas por listas', async () => {
    setViewport(390)
    renderPage()
    await screen.findByRole('region', { name: 'Totais do período' })
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getAllByRole('list').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByRole('button', { name: 'Selecionar a pagar' })).toBeInTheDocument()
  })

  it('operador vê o relatório, mas não paga', async () => {
    org.role = 'operator'
    renderPage()
    await screen.findByRole('region', { name: 'Totais do período' })
    expect(screen.queryByRole('button', { name: 'Selecionar a pagar' })).not.toBeInTheDocument()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
  })
})
