import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Product } from '../../../lib/api/products'
import { AddItemSheet } from './AddItemSheet'

const api = vi.hoisted(() => ({
  addQuoteItem: vi.fn(),
  createProduct: vi.fn(),
  calculateQuoteTiers: vi.fn(),
  listOperationProfileOptions: vi.fn(),
}))

vi.mock('../../../lib/api/quotes', () => ({ addQuoteItem: api.addQuoteItem }))
vi.mock('../../../lib/api/products', () => ({ createProduct: api.createProduct }))
vi.mock('../../../lib/api/pricing', () => ({ calculateQuoteTiers: api.calculateQuoteTiers }))
vi.mock('../../../lib/api/operationProfiles', () => ({
  listOperationProfileOptions: api.listOperationProfileOptions,
}))
vi.mock('../../../lib/api/organizations', () => ({ publicAssetUrl: (p: string) => p }))

const product = (id: string, name: string) => ({ id, name, image_path: null }) as unknown as Product
const PRODUCTS = [
  product('p1', 'Chaveiro Ônix'),
  product('p2', 'Vaso Espiral'),
  product('p3', 'Suporte Celular'),
]

function renderSheet(overrides: Partial<Parameters<typeof AddItemSheet>[0]> = {}) {
  const props = {
    open: true,
    onClose: vi.fn(),
    orgId: 'org1',
    quoteId: 'q1',
    docType: 'quote' as const,
    products: PRODUCTS,
    documentProductIds: [],
    tierList: [10, 50, 100],
    onAdded: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AddItemSheet {...props} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return props
}

beforeEach(() => {
  localStorage.clear()
  api.addQuoteItem.mockResolvedValue(undefined)
  api.calculateQuoteTiers.mockImplementation((_id: string, [qty]: number[]) =>
    Promise.resolve([
      { quantity: qty, price: 5, total: qty * 5, days: 1, hours: 2, warnings: [], errors: [] },
    ]),
  )
  api.listOperationProfileOptions.mockResolvedValue([
    { id: 'op1', name: 'Padrão', organization_id: 'org1' },
  ])
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('AddItemSheet', () => {
  it('filtra sem diferenciar acentos e oferece criar com o texto digitado', async () => {
    renderSheet()
    await userEvent.type(screen.getByRole('combobox'), 'onix')
    const options = screen.getAllByRole('option')
    expect(options[0]).toHaveTextContent('Chaveiro Ônix')
    expect(options).toHaveLength(2)
    expect(options[1]).toHaveTextContent('Criar produto “onix”')
  })

  // Prazos maiores: o preço vem de um cálculo com debounce e estourava com a máquina ocupada.
  it(
    'Enter escolhe, o atalho define a quantidade e adiciona ao orçamento',
    { timeout: 15_000 },
    async () => {
      const props = renderSheet()
      await userEvent.type(screen.getByRole('combobox'), 'vaso{Enter}')
      expect(screen.getByText('Vaso Espiral')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: '50 un' }))
      await waitFor(() => expect(screen.getByText('R$ 250,00')).toBeInTheDocument(), {
        timeout: 5000,
      })
      await userEvent.click(screen.getByRole('button', { name: /adicionar ao orçamento/i }))
      await waitFor(() => expect(api.addQuoteItem).toHaveBeenCalledWith('q1', 'p2', 50))
      expect(props.onAdded).toHaveBeenCalledWith('Vaso Espiral')
      expect(props.onClose).toHaveBeenCalled()
      expect(JSON.parse(localStorage.getItem('tera:recentProducts:org1') ?? '[]')).toEqual(['p2'])
    },
  )

  it('mostra os itens do documento em "Usados recentemente"', () => {
    renderSheet({ documentProductIds: ['p3'] })
    expect(screen.getByText('Usados recentemente')).toBeInTheDocument()
    expect(screen.getAllByRole('option')[0]).toHaveTextContent('Suporte Celular')
  })

  it('cria o produto com o nome da busca e segue para a quantidade', async () => {
    api.createProduct.mockResolvedValue(product('p9', 'Luminária Lua'))
    renderSheet()
    await userEvent.type(screen.getByRole('combobox'), 'Luminária Lua')
    await userEvent.click(screen.getByRole('option', { name: /criar produto/i }))
    expect(screen.getByLabelText('Nome do produto')).toHaveValue('Luminária Lua')

    await userEvent.click(screen.getByRole('button', { name: /criar e escolher quantidade/i }))
    expect(await screen.findByText('Informe o tempo total, ex.: 4h53m.')).toBeInTheDocument()
    expect(api.createProduct).not.toHaveBeenCalled()

    await userEvent.type(screen.getByLabelText(/tempo de impressão/i), '2h30m')
    await userEvent.clear(screen.getByLabelText(/peso/i))
    await userEvent.type(screen.getByLabelText(/peso/i), '40')
    await userEvent.click(screen.getByRole('button', { name: /criar e escolher quantidade/i }))

    await waitFor(() => expect(api.createProduct).toHaveBeenCalledTimes(1))
    expect(api.createProduct).toHaveBeenCalledWith('org1', expect.anything())
    expect(api.createProduct.mock.calls[0]?.[1]).toMatchObject({
      name: 'Luminária Lua',
      operation_profile_id: 'op1',
      slice_time_raw: '2h30m',
      filaments: [expect.objectContaining({ model_grams: 40 })],
    })
    expect(await screen.findByText(/produto criado/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /adicionar ao orçamento/i })).toBeInTheDocument()
  })

  it('sem produtos cadastrados abre direto no cadastro rápido', async () => {
    renderSheet({ products: [], docType: 'order' })
    expect(await screen.findByLabelText('Nome do produto')).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })
})
