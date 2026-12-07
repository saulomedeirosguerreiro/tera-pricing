import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DiscountKind } from '../../../lib/quotes/discount'
import { DocumentDiscountRow } from './DocumentDiscountRow'

function Harness({ onChange }: { onChange: (k: DiscountKind | null, v: number | null) => void }) {
  const [state, setState] = useState<{ kind: DiscountKind | null; value: number | null }>({
    kind: null,
    value: null,
  })
  return (
    <DocumentDiscountRow
      {...state}
      amount={
        state.value ? (state.kind === 'percent' ? 200 * (state.value / 100) : state.value) : 0
      }
      onChange={(kind, value) => {
        setState({ kind, value })
        onChange(kind, value)
      }}
    />
  )
}

afterEach(cleanup)

describe('DocumentDiscountRow', () => {
  it('adiciona, troca o tipo e remove o desconto', async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: /adicionar desconto/i }))
    await userEvent.click(screen.getByRole('button', { name: '10%' }))
    expect(onChange).toHaveBeenLastCalledWith('percent', 10)
    expect(screen.getByText(/− R\$\s20,00/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('radio', { name: 'R$' }))
    expect(onChange).toHaveBeenLastCalledWith('amount', 10)
    const input = screen.getByLabelText('Valor do desconto')
    await userEvent.clear(input)
    await userEvent.type(input, '15,5')
    expect(onChange).toHaveBeenLastCalledWith('amount', 15.5)

    await userEvent.click(screen.getByRole('button', { name: 'Remover desconto' }))
    expect(onChange).toHaveBeenLastCalledWith(null, null)
    expect(screen.getByRole('button', { name: /adicionar desconto/i })).toBeInTheDocument()
  })
})
