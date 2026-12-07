import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseMoneyInput } from '../../../lib/quotes/quickItems'
import { QuickItemsEditor } from './QuickItemsEditor'

const api = vi.hoisted(() => ({
  addQuickQuoteItem: vi.fn(),
  uploadQuoteItemImage: vi.fn(),
}))
vi.mock('../../../lib/api/quotes', () => api)

function renderEditor(initialRows = 3) {
  const onChanged = vi.fn().mockResolvedValue(undefined)
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <QuickItemsEditor
            orgId="org1"
            quoteId="q1"
            initialRows={initialRows}
            onChanged={onChanged}
          />
        ),
      },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
  return { onChanged }
}

async function fillRow(n: number, name: string, price: string, qty?: string) {
  await userEvent.type(screen.getByLabelText(`Nome do item ${n}`), name)
  await userEvent.type(screen.getByLabelText(`Preço por unidade do item ${n}`), price)
  if (qty != null) {
    const input = screen.getByLabelText(`Quantidade do item ${n}`)
    await userEvent.clear(input)
    await userEvent.type(input, qty)
  }
}

beforeEach(() => {
  api.addQuickQuoteItem.mockResolvedValue('new-id')
  api.uploadQuoteItemImage.mockResolvedValue('org1/quote-items/abc.png')
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('parseMoneyInput', () => {
  it.each([
    ['25', 25],
    ['25,5', 25.5],
    ['1.234,50', 1234.5],
    ['R$ 12,90', 12.9],
    ['12.9', 12.9],
  ])('%s -> %s', (text, value) => expect(parseMoneyInput(text)).toBe(value))
  it('vazio é NaN', () => expect(parseMoneyInput('  ')).toBeNaN())
})

describe('QuickItemsEditor', () => {
  it('abre com as linhas pedidas e quantidade 1', () => {
    renderEditor(3)
    expect(screen.getAllByLabelText(/^Nome do item/)).toHaveLength(3)
    expect(screen.getByLabelText('Quantidade do item 1')).toHaveValue(1)
  })

  it('calcula o total da linha: preço × quantidade, aceitando vírgula', async () => {
    renderEditor(1)
    await fillRow(1, 'Chaveiro', '12,50', '3')
    // total da linha e soma do rascunho
    expect(screen.getAllByText('R$ 37,50', { selector: 'strong' })).toHaveLength(2)
    expect(screen.getByText(/1 item ·/)).toBeInTheDocument()
  })

  it('adiciona e remove linhas na tela', async () => {
    renderEditor(1)
    await userEvent.click(screen.getByRole('button', { name: /adicionar item/i }))
    expect(screen.getAllByLabelText(/^Nome do item/)).toHaveLength(2)
    expect(screen.getByLabelText('Nome do item 2')).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Remover item 1' }))
    expect(screen.getAllByLabelText(/^Nome do item/)).toHaveLength(1)
  })

  it('salva vários itens (uma chamada por linha) e ignora linhas em branco', async () => {
    const { onChanged } = renderEditor(3)
    await fillRow(1, 'Vaso', '40')
    await fillRow(3, 'Suporte', '15,9', '5')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar 2 itens' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
    expect(api.addQuickQuoteItem).toHaveBeenCalledTimes(2)
    expect(api.addQuickQuoteItem).toHaveBeenNthCalledWith(1, 'q1', {
      name: 'Vaso',
      unitPrice: 40,
      quantity: 1,
      imagePath: null,
    })
    expect(api.addQuickQuoteItem).toHaveBeenNthCalledWith(2, 'q1', {
      name: 'Suporte',
      unitPrice: 15.9,
      quantity: 5,
      imagePath: null,
    })
    // depois de salvar sobra uma linha em branco
    expect(screen.getAllByLabelText(/^Nome do item/)).toHaveLength(1)
    expect(screen.getByLabelText('Nome do item 1')).toHaveValue('')
  })

  it('valida nome e preço antes de enviar', async () => {
    renderEditor(2)
    await userEvent.type(screen.getByLabelText('Preço por unidade do item 1'), '10')
    await userEvent.type(screen.getByLabelText('Nome do item 2'), 'Sem preço')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar 2 itens' }))
    expect(await screen.findByText('Informe o nome do item.')).toBeInTheDocument()
    expect(screen.getByText('Informe o preço.')).toBeInTheDocument()
    expect(api.addQuickQuoteItem).not.toHaveBeenCalled()
  })

  it('falha parcial: mantém só a linha que falhou, com o erro', async () => {
    api.addQuickQuoteItem
      .mockResolvedValueOnce('ok')
      .mockRejectedValueOnce(new Error('quote not found'))
    const { onChanged } = renderEditor(2)
    await fillRow(1, 'A', '1')
    await fillRow(2, 'B', '2')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar 2 itens' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    const names = screen.getAllByLabelText(/^Nome do item/)
    expect(names).toHaveLength(1)
    expect(names[0]).toHaveValue('B')
    expect(screen.getByText(/1 item salvo/)).toBeInTheDocument()
  })

  it('envia a imagem antes de criar o item', async () => {
    renderEditor(1)
    await fillRow(1, 'Com foto', '9')
    const row = screen.getByLabelText('Nome do item 1').closest('li')!
    const fileInput = row.querySelector('input[type="file"]') as HTMLInputElement
    await userEvent.upload(fileInput, new File(['x'], 'foto.png', { type: 'image/png' }))
    await waitFor(() => expect(row.querySelector('img')).not.toBeNull())
    await userEvent.click(screen.getByRole('button', { name: 'Salvar item' }))
    await waitFor(() => expect(api.addQuickQuoteItem).toHaveBeenCalled())
    expect(api.uploadQuoteItemImage).toHaveBeenCalledWith('org1', expect.any(File))
    expect(api.addQuickQuoteItem).toHaveBeenCalledWith('q1', {
      name: 'Com foto',
      unitPrice: 9,
      quantity: 1,
      imagePath: 'org1/quote-items/abc.png',
    })
  })
})
