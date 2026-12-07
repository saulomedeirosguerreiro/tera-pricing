import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Customer } from '../../../lib/api/customers'
import type { Organization } from '../../../lib/api/organizations'
import { NewQuoteForm } from './NewQuoteForm'

const api = vi.hoisted(() => ({ createQuote: vi.fn(), createCustomer: vi.fn() }))
vi.mock('../../../lib/api/quotes', () => ({ createQuote: api.createQuote }))
vi.mock('../../../lib/api/customers', () => ({ createCustomer: api.createCustomer }))

const org = {
  default_payment_terms: 'Pix',
  default_delivery_terms: 'Retirada',
  default_notes: '',
} as Organization
const customers = [{ id: 'c1', name: 'Casa Alecrim' }] as Customer[]

function renderAt(url: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/quotes/new',
        element: <NewQuoteForm orgId="org1" customers={customers} org={org} userId="u1" />,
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
