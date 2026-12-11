import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Sale } from '../../lib/api/sales'
import { todayIso } from '../../lib/quotes/commissionReport'
import { setViewport } from '../../test/viewport'
import SalesPage from './SalesPage'

const org = vi.hoisted(() => ({ role: 'owner' }))
const api = vi.hoisted(() => ({ listSales: vi.fn(), deleteSale: vi.fn() }))

vi.mock('../../lib/org/OrgProvider', () => ({
  useOrg: () => ({
    activeMembership: { role: org.role, organization: { id: 'org1', name: 'Tera' } },
  }),
}))
vi.mock('../../lib/api/finance', async (orig) => ({
  ...(await orig<typeof import('../../lib/api/finance')>()),
  invalidateFinance: vi.fn().mockResolvedValue(undefined),
  listAccounts: vi.fn().mockResolvedValue([]),
  listCategories: vi.fn().mockResolvedValue([]),
  listEntries: vi.fn().mockResolvedValue([]),
  listTransactions: vi.fn().mockResolvedValue([]),
}))
vi.mock('../../lib/api/customers', () => ({ listCustomers: vi.fn().mockResolvedValue([]) }))
vi.mock('../../lib/api/sales', () => ({
  listSales: api.listSales,
  deleteSale: api.deleteSale,
  createSale: vi.fn(),
  updateSale: vi.fn(),
}))

const today = todayIso()
const sale = (over: Partial<Sale>): Sale =>
  ({
    id: 's1',
    organization_id: 'org1',
    quote_id: 'q1',
    customer_id: null,
    order_number_snapshot: '2026-007',
    customer_name_snapshot: 'IDACE',
    description: null,
    total_amount: 1680,
    status: 'active',
    sold_on: today,
    received_amount: 840,
    receivable_open_amount: 420,
    costs_paid_amount: 0,
    payable_open_amount: 0,
    ...over,
  }) as Sale

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/sales']}>
        <SalesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  org.role = 'owner'
  api.listSales.mockResolvedValue([
    sale({}),
    sale({
      id: 's2',
      quote_id: null,
      order_number_snapshot: null,
      customer_name_snapshot: 'Ateliê Lume',
      total_amount: 300,
      received_amount: 300,
      receivable_open_amount: 0,
    }),
  ])
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('SalesPage', () => {
  it('em tela larga lista as vendas em tabela e soma os totais', async () => {
    renderPage()
    const table = await screen.findByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    expect(screen.queryByRole('list', { name: 'Vendas' })).not.toBeInTheDocument()
    const totals = screen.getByRole('region', { name: 'Totais' })
    expect(within(totals).getByText('Vendido').nextSibling).toHaveTextContent('R$ 1.980,00')
    expect(within(totals).getByText('Recebido').nextSibling).toHaveTextContent('R$ 1.140,00')
    expect(within(totals).getByText('Sem previsão').nextSibling).toHaveTextContent('R$ 420,00')
  })

  it('abre o extrato pelo nome do cliente', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'IDACE' }))
    const sheet = screen.getByRole('dialog', { name: 'Venda · IDACE' })
    expect(within(sheet).getByRole('link', { name: 'Abrir pedido' })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Definir recebimento' })).toBeInTheDocument()
  })

  it('no celular troca a tabela por cards e guarda a situação no painel de filtros', async () => {
    setViewport(390)
    renderPage()
    const list = await screen.findByRole('list', { name: 'Vendas' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Filtros' }))
    await userEvent.selectOptions(screen.getByLabelText('Situação'), 'paid')
    await userEvent.click(screen.getByRole('button', { name: 'Ver 1 venda' }))
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)

    await userEvent.click(screen.getByRole('button', { name: 'Remover filtro Pagas' }))
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)

    await userEvent.click(within(list).getByRole('button', { name: /IDACE/ }))
    const sheet = screen.getByRole('dialog', { name: 'Venda · IDACE' })
    expect(within(sheet).getAllByRole('button', { name: 'Definir recebimento' })).toHaveLength(1)
  })

  it('operador vê acesso restrito', () => {
    org.role = 'operator'
    renderPage()
    expect(screen.getByText('Acesso restrito')).toBeInTheDocument()
  })
})
