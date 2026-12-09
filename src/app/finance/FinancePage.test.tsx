import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FinancialEntry } from '../../lib/api/finance'
import type { Sale } from '../../lib/api/sales'
import { todayIso } from '../../lib/quotes/commissionReport'
import { SaleLedger } from '../sales/SaleLedger'
import FinancePage from './FinancePage'

const org = vi.hoisted(() => ({ role: 'owner' }))
const api = vi.hoisted(() => ({
  listAccounts: vi.fn(),
  listCategories: vi.fn(),
  listEntries: vi.fn(),
  listTransactions: vi.fn(),
  listSales: vi.fn(),
  settleEntry: vi.fn(),
  createInstallments: vi.fn(),
}))

vi.mock('../../lib/org/OrgProvider', () => ({
  useOrg: () => ({ activeMembership: { role: org.role, organization: { id: 'org1' } } }),
}))
vi.mock('../../lib/api/finance', async (orig) => ({
  ...(await orig<typeof import('../../lib/api/finance')>()),
  invalidateFinance: vi.fn().mockResolvedValue(undefined),
  listAccounts: api.listAccounts,
  listCategories: api.listCategories,
  listEntries: api.listEntries,
  listTransactions: api.listTransactions,
  settleEntry: api.settleEntry,
  createInstallments: api.createInstallments,
}))
vi.mock('../../lib/api/sales', () => ({ listSales: api.listSales }))

const today = todayIso()
const entry = (over: Partial<FinancialEntry>): FinancialEntry =>
  ({
    id: 'e1',
    organization_id: 'org1',
    direction: 'receivable',
    sale_id: null,
    counterparty_name: 'IDACE',
    description: null,
    amount: 840,
    paid_amount: 0,
    due_date: today,
    category_id: 'c1',
    account_id: null,
    payment_method: null,
    installment_number: null,
    installment_count: null,
    origin: 'manual',
    status: 'open',
    settled_on: null,
    ...over,
  }) as FinancialEntry

const sale = {
  id: 's1',
  organization_id: 'org1',
  quote_id: 'q1',
  order_number_snapshot: '2026-007',
  customer_name_snapshot: 'IDACE',
  total_amount: 1680,
  status: 'active',
  sold_on: today,
  received_amount: 840,
  receivable_open_amount: 0,
  costs_paid_amount: 0,
  payable_open_amount: 0,
} as Sale

function wrap(ui: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  org.role = 'owner'
  api.listAccounts.mockResolvedValue([
    { id: 'acc1', name: 'Caixa Principal', is_default: true, archived_at: null, balance: 840 },
  ])
  api.listCategories.mockResolvedValue([{ id: 'c1', name: 'Vendas', direction: 'in' }])
  api.listTransactions.mockResolvedValue([])
  api.listSales.mockResolvedValue([sale])
  api.listEntries.mockResolvedValue([
    entry({ id: 'e1', paid_amount: 300 }),
    entry({ id: 'e2', direction: 'payable', counterparty_name: 'Ana', amount: 168 }),
    entry({ id: 'e3', status: 'cancelled', amount: 999 }),
  ])
  api.settleEntry.mockResolvedValue(undefined)
  api.createInstallments.mockResolvedValue(undefined)
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('FinancePage', () => {
  it('operador não vê o financeiro', () => {
    org.role = 'operator'
    wrap(<FinancePage />)
    expect(screen.getByText('Acesso restrito')).toBeInTheDocument()
    expect(api.listEntries).not.toHaveBeenCalled()
  })

  it('totais de contas a pagar e a receber (canceladas fora)', async () => {
    wrap(<FinancePage />)
    const totals = await screen.findByRole('region', { name: 'Totais' })
    await waitFor(() =>
      expect(within(totals).getByText('A receber').nextSibling).toHaveTextContent('R$ 540,00'),
    )
    expect(within(totals).getByText('A pagar').nextSibling).toHaveTextContent('R$ 168,00')
    expect(within(totals).getByText('Já recebido').nextSibling).toHaveTextContent('R$ 300,00')
  })

  it('registra o recebimento do que está em aberto, na conta padrão', async () => {
    wrap(<FinancePage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Receber' }))
    const sheet = screen.getByRole('dialog', { name: 'Registrar recebimento' })
    expect(within(sheet).getByLabelText('Valor recebido')).toHaveValue('540,00')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Confirmar' }))
    await waitFor(() =>
      expect(api.settleEntry).toHaveBeenCalledWith(expect.objectContaining({ id: 'e1' }), {
        amount: 540,
        occurred_on: today,
        account_id: 'acc1',
        payment_method: null,
      }),
    )
  })

  it('não deixa receber mais do que está em aberto', async () => {
    wrap(<FinancePage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Receber' }))
    const sheet = screen.getByRole('dialog', { name: 'Registrar recebimento' })
    const amount = within(sheet).getByLabelText('Valor recebido')
    await userEvent.clear(amount)
    await userEvent.type(amount, '600')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Confirmar' }))
    expect(
      await within(sheet).findByText('Valor maior que o que está em aberto.'),
    ).toBeInTheDocument()
    expect(api.settleEntry).not.toHaveBeenCalled()
  })
})

describe('SaleLedger', () => {
  it('mostra o que falta prever e sugere esse valor ao definir o recebimento', async () => {
    api.listEntries.mockResolvedValue([])
    wrap(<SaleLedger sale={sale} />)
    expect(screen.getByText('Sem previsão').nextSibling).toHaveTextContent('R$ 840,00')
    expect(screen.getByRole('alert')).toHaveTextContent('ainda sem previsão')

    await userEvent.click(screen.getByRole('button', { name: 'Definir recebimento' }))
    const sheet = screen.getByRole('dialog', { name: 'Definir recebimento' })
    expect(within(sheet).getByLabelText('Valor total')).toHaveValue('840,00')
    const count = within(sheet).getByLabelText('Parcelas')
    await userEvent.clear(count)
    await userEvent.type(count, '2')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(api.createInstallments).toHaveBeenCalledTimes(1))
    const [orgId, header, rows] = api.createInstallments.mock.calls[0] as [
      string,
      { direction: string; sale_id: string },
      { amount: number; due_date: string }[],
    ]
    expect(orgId).toBe('org1')
    expect(header).toMatchObject({ direction: 'receivable', sale_id: 's1' })
    expect(rows.map((r) => r.amount)).toEqual([420, 420])
    expect(rows[0].due_date).toBe(today)
  })
})
