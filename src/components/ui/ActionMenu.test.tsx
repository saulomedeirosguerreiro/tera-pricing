import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setViewport } from '../../test/viewport'
import { ActionMenu } from './ActionMenu'

function setup() {
  const onDetails = vi.fn()
  const onDelete = vi.fn()
  render(
    <ActionMenu
      label="Mais ações de Fornecedor X"
      items={[
        { label: 'Detalhes', onSelect: onDetails },
        { label: 'Reabrir', onSelect: vi.fn(), hidden: true },
        { label: 'Excluir', onSelect: onDelete, danger: true },
      ]}
    />,
  )
  return { onDetails, onDelete, user: userEvent.setup() }
}

afterEach(() => cleanup())

describe('ActionMenu', () => {
  it('abre, executa a ação e fecha', async () => {
    const { user, onDelete } = setup()
    const trigger = screen.getByRole('button', { name: 'Mais ações de Fornecedor X' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.queryByRole('menuitem', { name: 'Reabrir' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: 'Excluir' }))
    expect(onDelete).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('anda com as setas e devolve o foco ao fechar com Esc', async () => {
    const { user, onDetails } = setup()
    const trigger = screen.getByRole('button', { name: 'Mais ações de Fornecedor X' })
    await user.click(trigger)
    expect(screen.getByRole('menuitem', { name: 'Detalhes' })).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Excluir' })).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Detalhes' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(onDetails).not.toHaveBeenCalled()
  })

  it('no celular abre as ações num painel', async () => {
    setViewport(390)
    const { user, onDetails } = setup()
    await user.click(screen.getByRole('button', { name: 'Mais ações de Fornecedor X' }))
    expect(screen.getByRole('dialog', { name: 'Mais ações de Fornecedor X' })).toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: 'Detalhes' }))
    expect(onDetails).toHaveBeenCalledOnce()
  })

  it('não aparece quando não há ação', () => {
    render(
      <ActionMenu label="Mais ações" items={[{ label: 'X', onSelect: vi.fn(), hidden: true }]} />,
    )
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
