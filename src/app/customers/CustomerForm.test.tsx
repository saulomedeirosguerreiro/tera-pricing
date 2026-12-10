import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Customer } from '../../lib/api/customers'
import { CustomerForm } from './CustomerForm'

const api = vi.hoisted(() => ({
  createCustomer: vi.fn(),
  updateCustomer: vi.fn(),
  uploadCustomerImage: vi.fn(),
  setCustomerImage: vi.fn(),
}))
vi.mock('../../lib/api/customers', () => api)

beforeEach(() => {
  api.createCustomer.mockResolvedValue({ id: 'c1', name: 'Casa Alecrim', image_path: null })
  api.uploadCustomerImage.mockResolvedValue('org1/customers/c1-1.png')
  api.setCustomerImage.mockResolvedValue(undefined)
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const logo = () => new File(['png'], 'logo.png', { type: 'image/png' })
function fileInput(container: HTMLElement): HTMLInputElement {
  const input = container.querySelector('input[type="file"]')
  if (!(input instanceof HTMLInputElement)) throw new Error('input de arquivo não encontrado')
  return input
}
const existing = {
  id: 'c9',
  organization_id: 'org1',
  name: 'Ateliê Nimbus',
  contact: null,
  image_path: 'org1/customers/c9-old.webp',
  show_name_with_logo: true,
} as Customer

describe('CustomerForm · nome ao lado da logo no PDF', () => {
  const option = 'Mostrar o nome ao lado da logo no PDF'

  it('sem imagem a opção não aparece e o cliente nasce mostrando o nome', async () => {
    const onCreated = vi.fn()
    render(<CustomerForm orgId="org1" onCreated={onCreated} onChanged={vi.fn()} />)
    expect(screen.queryByLabelText(new RegExp(option))).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Nome'), 'Casa Alecrim')
    await userEvent.click(screen.getByRole('button', { name: 'Criar cliente' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalled())
    expect(api.createCustomer).toHaveBeenCalledWith('org1', {
      name: 'Casa Alecrim',
      contact: null,
      show_name_with_logo: true,
    })
  })

  it('com logo vem marcada; desmarcar e salvar grava false', async () => {
    api.updateCustomer.mockResolvedValue(undefined)
    const onChanged = vi.fn()
    render(
      <CustomerForm orgId="org1" customer={existing} onCreated={vi.fn()} onChanged={onChanged} />,
    )
    const checkbox = screen.getByLabelText(new RegExp(option))
    expect(checkbox).toBeChecked()
    await userEvent.click(checkbox)
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(api.updateCustomer).toHaveBeenCalledWith('c9', {
      name: 'Ateliê Nimbus',
      contact: null,
      show_name_with_logo: false,
    })
  })

  it('cliente que já esconde o nome abre com a opção desmarcada', () => {
    render(
      <CustomerForm
        orgId="org1"
        customer={{ ...existing, show_name_with_logo: false }}
        onCreated={vi.fn()}
        onChanged={vi.fn()}
      />,
    )
    expect(screen.getByLabelText(new RegExp(option))).not.toBeChecked()
  })
})

describe('CustomerForm · foto', () => {
  it('cliente existente: envia na hora e troca a foto', async () => {
    const onChanged = vi.fn()
    const { container } = render(
      <CustomerForm orgId="org1" customer={existing} onCreated={vi.fn()} onChanged={onChanged} />,
    )
    expect(container.querySelector('img')?.getAttribute('src')).toContain(
      'org-assets/org1/customers/c9-old.webp',
    )
    await userEvent.upload(fileInput(container), logo())
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(api.uploadCustomerImage).toHaveBeenCalledWith('org1', 'c9', expect.any(File))
    expect(api.setCustomerImage).toHaveBeenCalledWith(existing, 'org1/customers/c1-1.png')
  })

  it('remover foto pede confirmação e limpa', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const onChanged = vi.fn()
    render(
      <CustomerForm orgId="org1" customer={existing} onCreated={vi.fn()} onChanged={onChanged} />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Remover foto' }))
    expect(api.setCustomerImage).not.toHaveBeenCalled()

    confirm.mockReturnValue(true)
    await userEvent.click(screen.getByRole('button', { name: 'Remover foto' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(api.setCustomerImage).toHaveBeenCalledWith(existing, null)
  })

  it('cliente novo: mostra a prévia e envia a foto depois de criar', async () => {
    const onCreated = vi.fn()
    const { container } = render(
      <CustomerForm orgId="org1" onCreated={onCreated} onChanged={vi.fn()} />,
    )
    await userEvent.upload(fileInput(container), logo())
    await waitFor(() =>
      expect(container.querySelector('img')?.getAttribute('src')).toBe('blob:preview'),
    )
    expect(api.uploadCustomerImage).not.toHaveBeenCalled()

    await userEvent.type(screen.getByLabelText('Nome'), 'Casa Alecrim')
    await userEvent.click(screen.getByRole('button', { name: 'Criar cliente' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalled())
    expect(api.uploadCustomerImage).toHaveBeenCalledWith('org1', 'c1', expect.any(File))
    expect(onCreated.mock.calls[0][0]).toMatchObject({
      id: 'c1',
      image_path: 'org1/customers/c1-1.png',
    })
  })

  it('cliente novo: falha no envio da foto não impede a criação', async () => {
    api.uploadCustomerImage.mockRejectedValue(new Error('storage fora'))
    const onCreated = vi.fn()
    const { container } = render(
      <CustomerForm orgId="org1" onCreated={onCreated} onChanged={vi.fn()} />,
    )
    await userEvent.upload(fileInput(container), logo())
    await userEvent.type(screen.getByLabelText('Nome'), 'Casa Alecrim')
    await userEvent.click(screen.getByRole('button', { name: 'Criar cliente' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalled())
    expect(onCreated.mock.calls[0][0]).toMatchObject({ id: 'c1', image_path: null })
  })
})
