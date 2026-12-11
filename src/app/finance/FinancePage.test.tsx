import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FinancialEntry } from '../../lib/api/finance'
import type { Sale } from '../../lib/api/sales'
import { todayIso } from '../../lib/quotes/commissionReport'
import { setViewport } from '../../test/viewport'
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
  createTransaction: vi.fn(),
  listCashDays: vi.fn(),
  listAttachments: vi.fn(),
  listRecurrences: vi.fn(),
  createRecurrence: vi.fn(),
  setRecurrenceActive: vi.fn(),
  generateRecurringEntries: vi.fn(),
  uploadAttachments: vi.fn(),
  listClosingAccounts: vi.fn(),
  closeCashDay: vi.fn(),
  reopenCashDay: vi.fn(),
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
  createTransaction: api.createTransaction,
}))
vi.mock('../../lib/api/attachments', async (orig) => ({
  ...(await orig<typeof import('../../lib/api/attachments')>()),
  listAttachments: api.listAttachments,
  uploadAttachments: api.uploadAttachments,
}))
vi.mock('../../lib/api/recurrences', () => ({
  listRecurrences: api.listRecurrences,
  createRecurrence: api.createRecurrence,
  updateRecurrence: vi.fn(),
  deleteRecurrence: vi.fn(),
  setRecurrenceActive: api.setRecurrenceActive,
  generateRecurringEntries: api.generateRecurringEntries,
}))
vi.mock('../../lib/api/cashClosings', () => ({
  listCashDays: api.listCashDays,
  listClosingAccounts: api.listClosingAccounts,
  closeCashDay: api.closeCashDay,
  reopenCashDay: api.reopenCashDay,
}))
vi.mock('../../lib/api/sales', () => ({ listSales: api.listSales }))
// Recharts mede o contêiner, e o jsdom não tem layout: os gráficos viram marcadores.
vi.mock('./overview/OverviewCharts', () => ({
  CashFlowChart: () => <div data-testid="cash-flow-chart" />,
  BalanceChart: () => <div data-testid="balance-chart" />,
}))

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

// Os testes das abas antigas abrem direto em "A pagar / receber"; a Visão geral usa '/'.
function wrap(ui: React.ReactNode, path = '/?tab=entries') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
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
  api.settleEntry.mockResolvedValue('tx-new')
  api.listAttachments.mockResolvedValue([])
  api.listRecurrences.mockResolvedValue([])
  api.createRecurrence.mockResolvedValue(undefined)
  api.setRecurrenceActive.mockResolvedValue(undefined)
  api.generateRecurringEntries.mockResolvedValue(0)
  api.uploadAttachments.mockResolvedValue(0)
  api.createInstallments.mockResolvedValue(undefined)
  api.createTransaction.mockResolvedValue(undefined)
  api.listCashDays.mockResolvedValue([])
  api.listClosingAccounts.mockResolvedValue([])
  api.closeCashDay.mockResolvedValue(undefined)
  api.reopenCashDay.mockResolvedValue(undefined)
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

  it('abre a conta indicada no link do lembrete (?entry=)', async () => {
    wrap(<FinancePage />, '/?tab=entries&entry=e2')
    const sheet = await screen.findByRole('dialog', { name: 'Conta a pagar' })
    expect(within(sheet).getByDisplayValue('Ana')).toBeInTheDocument()
    await userEvent.click(within(sheet).getAllByRole('button', { name: 'Fechar' })[0])
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Conta a pagar' })).toBeNull())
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

  it('o comprovante escolhido na baixa sobe para a movimentação criada', async () => {
    wrap(<FinancePage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Receber' }))
    const sheet = screen.getByRole('dialog', { name: 'Registrar recebimento' })
    const file = new File(['pix'], 'comprovante.pdf', { type: 'application/pdf' })
    await userEvent.upload(within(sheet).getByLabelText('Adicionar comprovante'), file)
    expect(await within(sheet).findByText('comprovante.pdf')).toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Confirmar' }))
    await waitFor(() =>
      expect(api.uploadAttachments).toHaveBeenCalledWith('org1', { transaction_id: 'tx-new' }, [
        file,
      ]),
    )
  })

  it('recusa comprovante em formato não aceito', async () => {
    wrap(<FinancePage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Receber' }))
    const sheet = screen.getByRole('dialog', { name: 'Registrar recebimento' })
    const file = new File(['x'], 'planilha.exe', { type: 'application/x-msdownload' })
    await userEvent.upload(within(sheet).getByLabelText('Adicionar comprovante'), file, {
      applyAccept: false,
    })
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Formato não aceito')
  })

  it('mostra no clipe quantos comprovantes a conta e seus pagamentos têm', async () => {
    api.listTransactions.mockResolvedValue([{ id: 'p1', entry_id: 'e1', occurred_on: today }])
    api.listAttachments.mockResolvedValue([
      { id: 'a1', entry_id: 'e1', transaction_id: null, file_name: 'boleto.pdf', size_bytes: 10 },
      { id: 'a2', entry_id: null, transaction_id: 'p1', file_name: 'pix.png', size_bytes: 10 },
      { id: 'a3', entry_id: 'outro', transaction_id: null, file_name: 'x.pdf', size_bytes: 10 },
    ])
    wrap(<FinancePage />)
    expect(await screen.findByRole('button', { name: '2 comprovantes' })).toBeInTheDocument()
  })

  it('no celular agrupa as contas em cards e guarda as ações secundárias no menu', async () => {
    setViewport(390)
    api.listEntries.mockResolvedValue([
      entry({ id: 'e1', paid_amount: 300 }),
      entry({ id: 'e2', direction: 'payable', counterparty_name: 'Ana', amount: 168 }),
      entry({ id: 'e4', counterparty_name: 'Lume', amount: 90, paid_amount: 90, status: 'paid' }),
    ])
    wrap(<FinancePage />)
    const upcoming = await screen.findByRole('region', { name: 'Próximas' })
    expect(screen.queryByRole('table')).toBeNull()
    expect(within(upcoming).getAllByRole('listitem')).toHaveLength(2)
    const settled = screen.getByRole('region', { name: 'Quitadas e canceladas' })
    expect(within(settled).getByText('Lume')).toBeInTheDocument()
    expect(within(settled).queryByRole('button', { name: 'Receber' })).toBeNull()

    await userEvent.click(within(upcoming).getByRole('button', { name: 'Mais ações de Ana' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Detalhes' }))
    expect(await screen.findByRole('dialog', { name: 'Conta a pagar' })).toBeInTheDocument()
  })

  it('a baixa oferece atalhos para o valor todo ou a metade', async () => {
    wrap(<FinancePage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Receber' }))
    const sheet = screen.getByRole('dialog', { name: 'Registrar recebimento' })
    await userEvent.click(within(sheet).getByRole('button', { name: /Metade/ }))
    expect(within(sheet).getByLabelText('Valor recebido')).toHaveValue('270,00')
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

describe('Movimentações', () => {
  const tx = (over: Record<string, unknown>) => ({
    id: 't1',
    occurred_on: today,
    direction: 'in',
    amount: 300,
    account_id: 'acc1',
    category_id: 'c1',
    transfer_id: null,
    entry_id: null,
    sale_id: null,
    description: 'Venda no balcão',
    counterparty_name: null,
    payment_method: null,
    document_number: null,
    notes: null,
    ...over,
  })

  it('no celular agrupa por dia e mostra a transferência numa linha só', async () => {
    setViewport(390)
    api.listAccounts.mockResolvedValue([
      { id: 'acc1', name: 'Caixa Principal', is_default: true, archived_at: null, balance: 840 },
      { id: 'acc2', name: 'Banco', is_default: false, archived_at: null, balance: 0 },
    ])
    api.listTransactions.mockResolvedValue([
      tx({}),
      tx({ id: 't2', direction: 'out', amount: 120, description: 'Filamento' }),
      tx({ id: 't3', direction: 'out', amount: 500, transfer_id: 'tr1', description: null }),
      tx({
        id: 't4',
        direction: 'in',
        amount: 500,
        transfer_id: 'tr1',
        account_id: 'acc2',
        description: null,
      }),
    ])
    wrap(<FinancePage />, '/?tab=transactions')
    const list = await screen.findByRole('list')
    expect(screen.queryByRole('table')).toBeNull()
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    expect(within(list).getByText('Caixa Principal → Banco')).toBeInTheDocument()
    expect(screen.getByText('saldo do dia R$ 180,00')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Mais ações de Filamento' }))
    expect(await screen.findByRole('menuitem', { name: 'Excluir' })).toBeInTheDocument()
  })
})

describe('Contas & Caixas', () => {
  it('mostra cada conta num card, com as ações no menu', async () => {
    wrap(<FinancePage />, '/?tab=accounts')
    const list = await screen.findByRole('list', { name: 'Contas' })
    const card = within(list).getByRole('listitem')
    expect(card).toHaveTextContent('Caixa Principal')
    expect(card).toHaveTextContent('R$ 840,00')
    await userEvent.click(
      within(card).getByRole('button', { name: 'Mais ações de Caixa Principal' }),
    )
    expect(await screen.findByRole('menuitem', { name: 'Arquivar' })).toBeInTheDocument()
  })
})

describe('Contas recorrentes', () => {
  it('gera as contas que faltam ao abrir o financeiro, e não para o operador', async () => {
    wrap(<FinancePage />)
    await waitFor(() => expect(api.generateRecurringEntries).toHaveBeenCalledWith('org1'))
    cleanup()
    api.generateRecurringEntries.mockClear()
    org.role = 'operator'
    wrap(<FinancePage />)
    expect(api.generateRecurringEntries).not.toHaveBeenCalled()
  })

  it('cria uma recorrência mensal a partir do Nova conta, com a prévia das datas', async () => {
    wrap(<FinancePage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Nova conta' }))
    await userEvent.click(
      within(screen.getByRole('dialog', { name: 'Nova conta' })).getByRole('radio', {
        name: 'Recorrente',
      }),
    )
    const sheet = screen.getByRole('dialog', { name: 'Nova conta' })
    await userEvent.type(within(sheet).getByLabelText('Descrição'), 'Aluguel')
    await userEvent.type(within(sheet).getByLabelText('Valor de cada conta'), '1500')
    const start = within(sheet).getByLabelText('Primeiro vencimento')
    await userEvent.clear(start)
    await userEvent.type(start, '2027-01-10')
    expect(within(sheet).getByText('Mensal, todo dia 10')).toBeInTheDocument()
    expect(within(sheet).getByText(/Próximas: 10\/01\/2027 · 10\/02\/2027/)).toBeInTheDocument()

    await userEvent.click(within(sheet).getByRole('button', { name: 'Criar recorrência' }))
    await waitFor(() =>
      expect(api.createRecurrence).toHaveBeenCalledWith(
        'org1',
        expect.objectContaining({
          direction: 'payable',
          description: 'Aluguel',
          amount: 1500,
          frequency: 'monthly',
          start_date: '2027-01-10',
          end_date: null,
          max_occurrences: null,
          account_id: 'acc1',
        }),
      ),
    )
  })

  it('exige a quantidade quando o término é por número de vezes', async () => {
    wrap(<FinancePage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Nova conta' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Recorrente' }))
    const sheet = screen.getByRole('dialog', { name: 'Nova conta' })
    await userEvent.type(within(sheet).getByLabelText('Descrição'), 'Curso')
    await userEvent.type(within(sheet).getByLabelText('Valor de cada conta'), '90')
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Nº de vezes' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Criar recorrência' }))
    expect(await within(sheet).findByText('Informe quantas vezes (1 a 600).')).toBeInTheDocument()
    expect(api.createRecurrence).not.toHaveBeenCalled()
  })

  it('lista as recorrências e pausa uma delas', async () => {
    api.listRecurrences.mockResolvedValue([
      {
        id: 'r1',
        direction: 'payable',
        description: 'Internet',
        counterparty_name: 'Provedor',
        amount: 120,
        frequency: 'monthly',
        start_date: '2026-01-05',
        end_date: null,
        max_occurrences: null,
        active: true,
      },
    ])
    wrap(<FinancePage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Recorrências' }))
    const sheet = screen.getByRole('dialog', { name: 'Contas recorrentes' })
    expect(await within(sheet).findByText('Internet')).toBeInTheDocument()
    expect(within(sheet).getByText(/Mensal, todo dia 5 · sem data para acabar/)).toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Pausar' }))
    await waitFor(() => expect(api.setRecurrenceActive).toHaveBeenCalledWith('r1', false))
  })
})

const cashDay = (day: string, status: string, over: object = {}) => ({
  day,
  total_in: 300,
  total_out: 120,
  transaction_count: 2,
  status,
  closing_id: status === 'closed' ? `closing-${day}` : null,
  closed_at: status === 'closed' ? `${day}T21:00:00Z` : null,
  notes: null,
  reopened_at: null,
  reopen_reason: null,
  ...over,
})
const move = (id: string, direction: string, amount: number, occurred_on: string) => ({
  id,
  organization_id: 'org1',
  account_id: 'acc1',
  direction,
  amount,
  occurred_on,
  description: id,
  category_id: null,
  entry_id: null,
  transfer_id: null,
  counterparty_name: null,
  payment_method: null,
})

describe('Fechamento de caixa', () => {
  beforeEach(() => {
    api.listAccounts.mockResolvedValue([
      {
        id: 'acc1',
        name: 'Caixa Principal',
        is_default: true,
        archived_at: null,
        created_at: '2026-01-01T12:00:00Z',
        opening_balance: 100,
        balance: 780,
      },
    ])
    api.listCategories.mockResolvedValue([
      { id: 'adj-out', name: 'Ajuste de caixa', direction: 'out', system_key: 'adjustment_out' },
    ])
    api.listTransactions.mockResolvedValue([
      move('t1', 'in', 500, '2026-12-01'),
      move('t2', 'in', 300, '2026-12-02'),
      move('t3', 'out', 120, '2026-12-02'),
    ])
    api.listCashDays.mockResolvedValue([
      cashDay('2026-12-02', 'pending'),
      cashDay('2026-12-01', 'closed', { total_in: 500, total_out: 0, transaction_count: 1 }),
    ])
  })

  it('avisa em qualquer aba que há dias sem fechamento', async () => {
    wrap(<FinancePage />)
    expect(await screen.findByText(/Há 1 dia com movimentação sem fechamento/)).toBeInTheDocument()
  })

  it('no celular lista os dias em cards e oferece fechar o mais antigo', async () => {
    setViewport(390)
    wrap(<FinancePage />, '/?tab=closing')
    const list = await screen.findByRole('list', { name: 'Dias' })
    expect(screen.queryByRole('table')).toBeNull()
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(within(list).getByRole('button', { name: 'Ver' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('O dia 02/12')
    await userEvent.click(screen.getByRole('button', { name: 'Fechar o mais antigo' }))
    const sheet = screen.getByRole('dialog', { name: 'Fechar caixa' })
    expect(within(sheet).getByLabelText('Dia')).toHaveValue('2026-12-02')
  })

  it('fecha o dia pendente com o saldo conferido e o motivo da diferença', async () => {
    wrap(<FinancePage />, '/?tab=closing')
    await userEvent.click(await screen.findByRole('button', { name: 'Fechar caixa' }))
    const sheet = screen.getByRole('dialog', { name: 'Fechar caixa' })
    expect(within(sheet).getByLabelText('Dia')).toHaveValue('2026-12-02')
    expect(within(sheet).getByText('Saldo esperado').nextSibling).toHaveTextContent('R$ 780,00')

    await userEvent.type(within(sheet).getByLabelText('Saldo conferido'), '770')
    expect(within(sheet).getByText('Falta de R$ 10,00')).toBeInTheDocument()

    await userEvent.click(within(sheet).getByRole('button', { name: /^Fechar 02\/12/ }))
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('explique na observação')
    expect(api.closeCashDay).not.toHaveBeenCalled()

    await userEvent.type(within(sheet).getByLabelText('Motivo da diferença'), 'Troco a mais')
    await userEvent.click(within(sheet).getByRole('button', { name: /^Fechar 02\/12/ }))
    await waitFor(() =>
      expect(api.closeCashDay).toHaveBeenCalledWith(
        'org1',
        '2026-12-02',
        [{ account_id: 'acc1', counted_balance: 770, note: 'Troco a mais' }],
        '',
        false,
      ),
    )
  })

  it('a diferença pode virar um lançamento de ajuste', async () => {
    wrap(<FinancePage />, '/?tab=closing')
    await userEvent.click(await screen.findByRole('button', { name: 'Fechar caixa' }))
    const sheet = screen.getByRole('dialog', { name: 'Fechar caixa' })
    await userEvent.type(within(sheet).getByLabelText('Saldo conferido'), '770')
    await userEvent.click(within(sheet).getByRole('button', { name: /Lançar ajuste/ }))
    await waitFor(() =>
      expect(api.createTransaction).toHaveBeenCalledWith(
        'org1',
        expect.objectContaining({
          direction: 'out',
          amount: 10,
          occurred_on: '2026-12-02',
          account_id: 'acc1',
          category_id: 'adj-out',
        }),
      ),
    )
  })

  it('exige fechar junto os dias pendentes anteriores', async () => {
    api.listCashDays.mockResolvedValue([
      cashDay('2026-12-03', 'pending'),
      cashDay('2026-12-02', 'pending'),
    ])
    wrap(<FinancePage />, '/?tab=closing')
    const row = (await screen.findByText('03/12/2026')).closest('tr')!
    await userEvent.click(within(row).getByRole('button', { name: 'Fechar' }))
    const sheet = screen.getByRole('dialog', { name: 'Fechar caixa' })
    const confirm = within(sheet).getByRole('button', { name: /^Fechar 03\/12/ })
    expect(confirm).toBeDisabled()
    await userEvent.click(within(sheet).getByRole('checkbox'))
    await userEvent.click(confirm)
    await waitFor(() =>
      expect(api.closeCashDay).toHaveBeenCalledWith('org1', '2026-12-03', [], '', true),
    )
  })

  it('reabre um dia fechado só com motivo', async () => {
    api.listClosingAccounts.mockResolvedValue([
      {
        id: 'ca1',
        account_id: 'acc1',
        account_name: 'Caixa Principal',
        opening_balance: 100,
        total_in: 500,
        total_out: 0,
        expected_balance: 600,
        counted_balance: 600,
        difference: 0,
        note: null,
      },
    ])
    wrap(<FinancePage />, '/?tab=closing')
    await userEvent.click(await screen.findByRole('button', { name: 'Ver' }))
    const sheet = screen.getByRole('dialog', { name: 'Fechamento de 01/12/2026' })
    expect(await within(sheet).findByText(/confere/)).toBeInTheDocument()

    await userEvent.click(within(sheet).getByRole('button', { name: 'Reabrir caixa' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Confirmar reabertura' }))
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Informe o motivo')
    expect(api.reopenCashDay).not.toHaveBeenCalled()

    await userEvent.type(within(sheet).getByLabelText('Motivo da reabertura'), 'Valor errado')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Confirmar reabertura' }))
    await waitFor(() =>
      expect(api.reopenCashDay).toHaveBeenCalledWith('org1', '2026-12-01', 'Valor errado'),
    )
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

describe('Visão geral', () => {
  it('é a primeira aba: saldo, período, em aberto e a tabela do fluxo', async () => {
    api.listTransactions.mockResolvedValue([
      {
        id: 't1',
        direction: 'in',
        amount: 300,
        occurred_on: today,
        account_id: 'acc1',
        category_id: 'c1',
        transfer_id: null,
        entry_id: 'e1',
      },
      {
        id: 't2',
        direction: 'out',
        amount: 120,
        occurred_on: today,
        account_id: 'acc1',
        category_id: null,
        transfer_id: null,
        entry_id: null,
      },
    ])
    wrap(<FinancePage />, '/')
    expect(screen.getByRole('tab', { name: 'Visão geral' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    const kpis = await screen.findByRole('region', { name: 'Indicadores' })
    expect(within(kpis).getByText('Saldo em contas').nextSibling).toHaveTextContent('R$ 840,00')
    expect(within(kpis).getByText('Entradas no período').nextSibling).toHaveTextContent('R$ 300,00')
    expect(within(kpis).getByText('Saídas no período').nextSibling).toHaveTextContent('R$ 120,00')
    expect(within(kpis).getByText('Resultado do período').nextSibling).toHaveTextContent(
      'R$ 180,00',
    )
    const totals = screen.getByRole('region', { name: 'Totais' })
    expect(within(totals).getByText('A receber em aberto').nextSibling).toHaveTextContent(
      'R$ 540,00',
    )
    expect(within(totals).getByText('A pagar em aberto').nextSibling).toHaveTextContent('R$ 168,00')

    // O gráfico tem uma tabela equivalente para leitor de tela.
    const flow = screen.getByRole('table', { name: 'Fluxo de caixa por dia' })
    const row = within(flow).getByRole('row', {
      name: new RegExp(`^${today.slice(8)}/${today.slice(5, 7)} `),
    })
    expect(row).toHaveTextContent('R$ 300,00')
    expect(row).toHaveTextContent('R$ 120,00')

    expect(screen.getByText('Sem categoria')).toBeInTheDocument()
    expect(await screen.findByTestId('cash-flow-chart')).toBeInTheDocument()
  })

  it('no celular põe as pendências antes dos gráficos e alterna as categorias', async () => {
    setViewport(390)
    wrap(<FinancePage />, '/')
    const late = await screen.findByRole('heading', { name: 'Em atraso' })
    const flow = screen.getByRole('heading', { name: 'Fluxo de caixa' })
    expect(late.compareDocumentPosition(flow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    expect(screen.getByRole('heading', { name: 'Saídas por categoria' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Entradas por categoria' })).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: 'Entradas' }))
    expect(screen.getByRole('heading', { name: 'Entradas por categoria' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Saídas por categoria' })).toBeNull()
  })

  it('avisa quando a previsão deixa o saldo negativo', async () => {
    api.listEntries.mockResolvedValue([
      entry({ id: 'e9', direction: 'payable', counterparty_name: 'Imobiliária', amount: 5000 }),
    ])
    wrap(<FinancePage />, '/')
    expect(await screen.findByText(/o saldo fica negativo em/)).toBeInTheDocument()
    expect(screen.getByText(/Previsto em/).nextSibling).toHaveTextContent('-R$ 4.160,00')
  })

  it('recebe uma conta direto da lista de próximos vencimentos', async () => {
    wrap(<FinancePage />, '/')
    const soon = (await screen.findByRole('heading', { name: 'Próximos 7 dias' })).closest(
      'section',
    )!
    await userEvent.click(within(soon).getByRole('button', { name: 'Receber' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByLabelText(/Valor/)).toHaveValue('540,00')
  })

  it('sem nenhum lançamento, convida a começar', async () => {
    api.listEntries.mockResolvedValue([])
    wrap(<FinancePage />, '/')
    expect(await screen.findByText('Ainda não há nada para mostrar')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Lançar movimentação' }))
    expect(screen.getByRole('tab', { name: 'Movimentações' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })
})
