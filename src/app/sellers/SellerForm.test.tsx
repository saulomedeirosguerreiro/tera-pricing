import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OrgMember } from '../../lib/api/members'
import { SellerForm } from './SellerForm'

const api = vi.hoisted(() => ({ createSeller: vi.fn(), updateSeller: vi.fn() }))
vi.mock('../../lib/api/sellers', () => api)

const members: OrgMember[] = [
  {
    membershipId: 'm1',
    userId: 'u1',
    email: 'ana.souza@tera.com',
    role: 'operator',
    createdAt: '',
  },
]

beforeEach(() => api.createSeller.mockResolvedValue({ id: 's1', name: 'Ana Souza' }))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('SellerForm', () => {
  it('cria com todos os campos, guardando só os dígitos', async () => {
    const onCreated = vi.fn()
    render(
      <SellerForm
        defaultCommissionRate={7}
        orgId="org1"
        members={members}
        takenUserIds={new Set()}
        onCreated={onCreated}
        onChanged={vi.fn()}
      />,
    )
    await userEvent.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await userEvent.type(screen.getByLabelText('WhatsApp / telefone'), '11988887777')
    expect(screen.getByLabelText('WhatsApp / telefone')).toHaveValue('(11) 98888-7777')
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@tera.com')
    await userEvent.type(screen.getByLabelText('CPF / CNPJ'), '12abc34501de35')
    expect(screen.getByLabelText('CPF / CNPJ')).toHaveValue('12.ABC.345/01DE-35')
    await userEvent.type(screen.getByLabelText('Chave Pix'), 'ana@pix.com')
    await userEvent.selectOptions(screen.getByLabelText(/membro da equipe/i), 'u1')
    await userEvent.click(screen.getByRole('button', { name: 'Criar vendedor' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalled())
    expect(api.createSeller).toHaveBeenCalledWith('org1', {
      name: 'Ana Souza',
      phone: '11988887777',
      email: 'ana@tera.com',
      document: '12ABC34501DE35',
      pix_key: 'ana@pix.com',
      user_id: 'u1',
      default_commission_rate: 7,
    })
  })

  it('CPF inválido mostra erro e não salva; campos vazios viram null', async () => {
    render(
      <SellerForm
        defaultCommissionRate={7}
        orgId="org1"
        members={members}
        takenUserIds={new Set()}
        onCreated={vi.fn()}
        onChanged={vi.fn()}
      />,
    )
    await userEvent.type(screen.getByLabelText('Nome'), 'Bruno')
    await userEvent.type(screen.getByLabelText('CPF / CNPJ'), '111.111.111-11')
    await userEvent.click(screen.getByRole('button', { name: 'Criar vendedor' }))
    expect(await screen.findByText('CPF ou CNPJ inválido.')).toBeInTheDocument()
    expect(api.createSeller).not.toHaveBeenCalled()

    await userEvent.clear(screen.getByLabelText('CPF / CNPJ'))
    await userEvent.click(screen.getByRole('button', { name: 'Criar vendedor' }))
    await waitFor(() =>
      expect(api.createSeller).toHaveBeenCalledWith('org1', {
        name: 'Bruno',
        phone: null,
        email: null,
        document: null,
        pix_key: null,
        user_id: null,
        default_commission_rate: 7,
      }),
    )
  })
})
