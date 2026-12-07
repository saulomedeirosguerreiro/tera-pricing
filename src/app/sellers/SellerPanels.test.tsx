import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Seller } from '../../lib/api/sellers'
import { SellerDetail, SellerSheet } from './SellerPanels'

vi.mock('./SellerForm', () => ({ SellerForm: () => null }))

const seller = (image_path: string | null) =>
  ({ id: 's1', organization_id: 'org1', name: 'Ana Souza', image_path }) as Seller

function renderDetail(s: Seller) {
  return render(
    <SellerDetail
      orgId="org1"
      seller={s}
      members={[]}
      takenUserIds={new Set()}
      defaultCommissionRate={7}
      quotes={[]}
      totalOf={() => 0}
      onCreated={vi.fn()}
      onChanged={vi.fn()}
      onDelete={vi.fn()}
      onClose={vi.fn()}
    />,
  )
}

afterEach(cleanup)

describe('SellerDetail · foto', () => {
  it('com foto: clicar abre a foto grande', async () => {
    renderDetail(seller('org1/sellers/s1-1.webp'))
    await userEvent.click(screen.getByRole('button', { name: 'Ver foto de Ana Souza' }))
    const big = screen.getByRole('img', { name: 'Foto de Ana Souza' })
    expect(big.getAttribute('src')).toContain('org-assets/org1/sellers/s1-1.webp')
  })

  it('sem foto: só as iniciais, sem botão', () => {
    renderDetail(seller(null))
    expect(screen.queryByRole('button', { name: /Ver foto/ })).not.toBeInTheDocument()
  })
})

describe('SellerSheet · foto ampliada', () => {
  it('Esc na foto fecha só a foto, não a folha do vendedor', async () => {
    const onClose = vi.fn()
    render(
      <SellerSheet
        orgId="org1"
        seller={seller('org1/sellers/s1-1.webp')}
        members={[]}
        takenUserIds={new Set()}
        defaultCommissionRate={7}
        quotes={[]}
        totalOf={() => 0}
        onCreated={vi.fn()}
        onChanged={vi.fn()}
        onDelete={vi.fn()}
        onClose={onClose}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Ver foto de Ana Souza' }))
    const viewer = screen.getByRole('img', { name: 'Foto de Ana Souza' }).closest('dialog')!
    fireEvent(viewer, new Event('cancel', { cancelable: true }))
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.queryByRole('img', { name: 'Foto de Ana Souza' })).toBeNull()
  })
})
