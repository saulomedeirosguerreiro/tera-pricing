import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Customer } from '../../../lib/api/customers'
import type { Organization } from '../../../lib/api/organizations'
import type { Seller } from '../../../lib/api/sellers'
import { NewQuoteForm } from './NewQuoteForm'

const api = vi.hoisted(() => ({ createQuote: vi.fn(), createCustomer: vi.fn() }))
vi.mock('../../../lib/api/quotes', () => ({ createQuote: api.createQuote }))
vi.mock('../../../lib/api/customers', () => ({ createCustomer: api.createCustomer }))
const track = vi.hoisted(() => vi.fn())
vi.mock('../../../lib/analytics/ga', () => ({ track }))

const org = {
  default_payment_terms: 'Pix',
  default_delivery_terms: 'Retirada',
  default_notes: '',
  default_commission_rate: 7,
} as Organization
const customers = [{ id: 'c1', name: 'Casa Alecrim' }] as Customer[]
const sellers = [
  { id: 's1', name: 'Ana Souza', user_id: 'u1', default_commission_rate: 8 },
  { id: 's2', name: 'Bruno Lima', user_id: null, default_commission_rate: 6 },
] as Seller[]

function renderAt(url: string, userId = 'u9') {
  const router = createMemoryRouter(
    [
      {
        path: '/quotes/new',
        element: (
          <NewQuoteForm
            orgId="org1"
            customers={customers}
            sellers={sellers}
            org={org}
            userId={userId}
          />
        ),
      },
      { path: '/quotes/:id', element: <p>editor</p> },
    ],
    { initialEntries: [url] },
  )
  render(<RouterProvider router={router} />)
  return router
}

beforeEach(() => {
  api.createQuote.mockResolvedValue({ id: 'q9' })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('NewQuoteForm — padrão ou rápido', () => {
  it('sem modo, pergunta o tipo antes de começar', () => {
    renderAt('/quotes/new')
    expect(screen.getByRole('dialog', { name: 'Que tipo de orçamento?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /orçamento padrão/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /orçamento rápido/i })).toBeInTheDocument()
  })

  it('escolher rápido mantém o cliente da URL e cria com is_quick', async () => {
    const router = renderAt('/quotes/new?customer=c1')
    await userEvent.click(screen.getByRole('button', { name: /orçamento rápido/i }))
    expect(router.state.location.search).toContain('customer=c1')
    expect(router.state.location.search).toContain('mode=quick')
    expect(screen.getByRole('heading', { name: /orçamento rápido/i })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /criar orçamento/i }))
    await waitFor(() => expect(api.createQuote).toHaveBeenCalledTimes(1))
    expect(api.createQuote).toHaveBeenCalledWith(
      'org1',
      expect.objectContaining({ customer_id: 'c1', is_quick: true }),
    )
    await waitFor(() => expect(router.state.location.pathname).toBe('/quotes/q9'))
    expect(track).toHaveBeenCalledWith('quote_created', { mode: 'quick', doc_type: 'quote' })
  })

  it('o padrão cria sem is_quick', async () => {
    renderAt('/quotes/new?mode=standard&customer=c1')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /criar orçamento/i }))
    await waitFor(() => expect(api.createQuote).toHaveBeenCalledTimes(1))
    expect(api.createQuote.mock.calls[0]?.[1]).not.toHaveProperty('is_quick')
  })

  it('o atalho ⚡ (?mode=quick) vai direto, sem o modal', () => {
    renderAt('/quotes/new?mode=quick')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /orçamento rápido/i })).toBeInTheDocument()
  })
})

describe('NewQuoteForm — vendedor responsável', () => {
  it('é opcional: cria sem vendedor e sem comissão', async () => {
    renderAt('/quotes/new?mode=standard&customer=c1')
    expect(screen.getByLabelText('Vendedor responsável')).toHaveValue('')
    await userEvent.click(screen.getByRole('button', { name: /criar orçamento/i }))
    await waitFor(() => expect(api.createQuote).toHaveBeenCalledTimes(1))
    expect(api.createQuote.mock.calls[0]?.[1]).not.toHaveProperty('seller_id')
  })

  it('vendedor ligado ao usuário já vem escolhido, com a comissão padrão dele (8%)', async () => {
    renderAt('/quotes/new?mode=standard&customer=c1', 'u1')
    expect(screen.getByLabelText('Vendedor responsável')).toHaveValue('s1')
    expect(screen.getByLabelText('Comissão (%)')).toHaveValue(8)
    await userEvent.click(screen.getByRole('button', { name: /criar orçamento/i }))
    await waitFor(() => expect(api.createQuote).toHaveBeenCalledTimes(1))
    expect(api.createQuote).toHaveBeenCalledWith(
      'org1',
      expect.objectContaining({
        seller_id: 's1',
        seller_name_snapshot: 'Ana Souza',
        commission_rate: 8,
      }),
    )
  })

  it('trocar e limpar o vendedor; comissão fora de 5–10% bloqueia', async () => {
    renderAt('/quotes/new?mode=standard&customer=c1')
    await userEvent.selectOptions(screen.getByLabelText('Vendedor responsável'), 's2')
    const rate = screen.getByLabelText('Comissão (%)')
    expect(rate).toHaveValue(6) // o % padrão do Bruno, não o da empresa
    await userEvent.clear(rate)
    await userEvent.type(rate, '11')
    expect(screen.getByText(/Informe a comissão \(5% a 10%\)/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /criar orçamento/i }))
    expect(api.createQuote).not.toHaveBeenCalled()

    await userEvent.selectOptions(screen.getByLabelText('Vendedor responsável'), '')
    expect(screen.queryByLabelText('Comissão (%)')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /criar orçamento/i }))
    await waitFor(() => expect(api.createQuote).toHaveBeenCalledTimes(1))
    expect(api.createQuote.mock.calls[0]?.[1]).not.toHaveProperty('seller_id')
  })
})
