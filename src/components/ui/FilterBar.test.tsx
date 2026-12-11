import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setViewport } from '../../test/viewport'
import { FilterBar } from './FilterBar'

function setup(onRemove = vi.fn()) {
  const onSearch = vi.fn()
  render(
    <FilterBar
      search={{ label: 'Buscar', placeholder: 'Cliente ou pedido', value: '', onChange: onSearch }}
      primary={<div>Tipo</div>}
      chips={[{ label: 'Situação: vencidas', onRemove }]}
      summary="7 contas"
      applyLabel="Ver 7 contas"
    >
      <label>
        Categoria
        <select>
          <option>Todas</option>
        </select>
      </label>
    </FilterBar>,
  )
  return { onSearch, onRemove, user: userEvent.setup() }
}

afterEach(() => cleanup())

describe('FilterBar', () => {
  it('no desktop mostra todos os filtros em linha', async () => {
    const { user, onSearch } = setup()
    expect(screen.getByLabelText('Categoria')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Filtros/ })).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Buscar'), 'a')
    expect(onSearch).toHaveBeenCalledWith('a')
  })

  it('no celular guarda os filtros secundários num painel', async () => {
    setViewport(390)
    const { user, onRemove } = setup()
    expect(screen.getByText('Tipo')).toBeInTheDocument()
    expect(screen.getByText('7 contas')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Filtros/ }))
    const panel = screen.getByRole('dialog', { name: 'Filtros' })
    expect(within(panel).getByLabelText('Categoria')).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Ver 7 contas' }))
    await user.click(screen.getByRole('button', { name: 'Remover filtro Situação: vencidas' }))
    expect(onRemove).toHaveBeenCalledOnce()
  })
})
