import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { QuoteItemLine } from '../../../lib/api/quotes'
import { ItemDiscountSheet } from './ItemDiscountSheet'

const api = vi.hoisted(() => ({ setQuoteItemDiscount: vi.fn() }))
vi.mock('../../../lib/api/quotes', () => api)

const item: QuoteItemLine = {
  id: 'i1',
  quote_id: 'q1',
  product_id: null,
  product_name_snapshot: 'Vaso',
  quantity: 3,
  unit_price_snapshot: 12,
  total_snapshot: 36,
  is_custom_total: false,
  suggested_total_snapshot: 36,
  image_path: null,
  created_at: '2026-12-07T00:00:00Z',
  list_total_snapshot: 36,
  discount_kind: null,
  discount_value: null,
}

function renderSheet(overrides: Partial<QuoteItemLine> = {}) {
  const onClose = vi.fn()
  const onChanged = vi.fn().mockResolvedValue(undefined)
  render(
    <ItemDiscountSheet item={{ ...item, ...overrides }} onClose={onClose} onChanged={onChanged} />,
  )
  return { onClose, onChanged }
}

beforeEach(() => api.setQuoteItemDiscount.mockResolvedValue(undefined))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('ItemDiscountSheet', () => {
  it('desconto em R$ por unidade: prévia e chamada à API', async () => {
    const { onChanged, onClose } = renderSheet()
    await userEvent.click(screen.getByRole('radio', { name: /valor por unidade/i }))
    await userEvent.type(screen.getByLabelText(/desconto por unidade/i), '1')
    expect(screen.getByText(/R\$\s11,00/)).toBeInTheDocument()
    expect(screen.getByText(/R\$\s33,00/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar desconto' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(api.setQuoteItemDiscount).toHaveBeenCalledWith('i1', { kind: 'amount', value: 1 })
    expect(onChanged).toHaveBeenCalled()
  })

  it('atalho de percentual e vírgula', async () => {
    renderSheet()
    await userEvent.click(screen.getByRole('button', { name: '5%' }))
    expect(screen.getByText(/R\$\s11,40/)).toBeInTheDocument()
    const input = screen.getByLabelText(/desconto \(%\)/i)
    await userEvent.clear(input)
    await userEvent.type(input, '7,5')
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar desconto' }))
    await waitFor(() =>
      expect(api.setQuoteItemDiscount).toHaveBeenCalledWith('i1', { kind: 'percent', value: 7.5 }),
    )
  })

  it('bloqueia desconto acima do preço da unidade e acima de 100%', async () => {
    renderSheet()
    await userEvent.type(screen.getByLabelText(/desconto \(%\)/i), '120')
    expect(screen.getByRole('alert')).toHaveTextContent('Máximo 100%.')
    expect(screen.getByRole('button', { name: 'Aplicar desconto' })).toBeDisabled()
    await userEvent.click(screen.getByRole('radio', { name: /valor por unidade/i }))
    const input = screen.getByLabelText(/desconto por unidade/i)
    await userEvent.clear(input)
    await userEvent.type(input, '13')
    expect(screen.getByRole('alert')).toHaveTextContent(/passa do preço da unidade/)
    expect(api.setQuoteItemDiscount).not.toHaveBeenCalled()
  })

  it('marca o item como brinde com desconto de 100%', async () => {
    const { onChanged, onClose } = renderSheet()
    await userEvent.click(screen.getByRole('button', { name: 'Marcar como brinde' }))
    await waitFor(() =>
      expect(api.setQuoteItemDiscount).toHaveBeenCalledWith('i1', { kind: 'percent', value: 100 }),
    )
    expect(onChanged).toHaveBeenCalled()
    expect(onClose).toHaveBeenCalled()
  })

  it('item que já é brinde oferece remover o brinde, não marcar de novo', async () => {
    renderSheet({ discount_kind: 'percent', discount_value: 100, total_snapshot: 0 })
    expect(screen.queryByRole('button', { name: 'Marcar como brinde' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remover brinde' }))
    await waitFor(() => expect(api.setQuoteItemDiscount).toHaveBeenCalledWith('i1', null))
  })

  it('remove um desconto existente', async () => {
    renderSheet({ discount_kind: 'percent', discount_value: 10, total_snapshot: 32.4 })
    expect(screen.getByLabelText(/desconto \(%\)/i)).toHaveValue('10')
    await userEvent.click(screen.getByRole('button', { name: 'Remover desconto' }))
    await waitFor(() => expect(api.setQuoteItemDiscount).toHaveBeenCalledWith('i1', null))
  })
})
