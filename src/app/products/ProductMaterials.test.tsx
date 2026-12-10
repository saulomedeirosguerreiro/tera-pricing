import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useForm } from 'react-hook-form'
import { afterEach, describe, expect, it } from 'vitest'
import type { ProductInput } from '../../lib/validation/products'
import { emptyFilament } from './formShared'
import { simQuantity } from '../../lib/quotes/materials'
import { ProductMaterials } from './ProductMaterials'

afterEach(cleanup)

function Host({ filaments }: { filaments: ProductInput['filaments'] }) {
  const { control } = useForm<ProductInput>({
    defaultValues: {
      name: 'Vaso',
      operation_profile_id: 'p1',
      slice_time_raw: '1h',
      prep_time_raw: '',
      color_changes: 0,
      post_processing_min: 0,
      packaging_cost: 0,
      filaments,
    },
  })
  return <ProductMaterials control={control} />
}

describe('ProductMaterials', () => {
  it('simula gramas e rolos pela quantidade digitada', async () => {
    render(
      <Host
        filaments={[
          { ...emptyFilament, color_hex: '#ffffff', model_grams: 30, purge_grams: 9.38 },
          { ...emptyFilament, color_hex: '#000000', model_grams: 10 },
        ]}
      />,
    )
    let rows = screen.getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('#FFFFFF39 g1 rolo')

    const input = screen.getByLabelText('Quantidade para simular')
    await userEvent.clear(input)
    await userEvent.type(input, '50')

    rows = screen.getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('#FFFFFF1.969 g2 rolos')
    expect(rows[1]).toHaveTextContent('#000000500 g1 rolo')
    expect(screen.getByText('2.469 g · 3 rolos')).toBeInTheDocument()
  })

  it('sem gramas: pede para preencher, sem aviso de itens de fora', () => {
    render(<Host filaments={[emptyFilament]} />)
    expect(screen.getByText(/Preencha as gramas dos filamentos/)).toBeInTheDocument()
    expect(screen.queryByText(/sem dados de filamento/)).not.toBeInTheDocument()
  })

  it('quantidade inválida vira 1', () => {
    expect(simQuantity('')).toBe(1)
    expect(simQuantity('0')).toBe(1)
    expect(simQuantity('-3')).toBe(1)
    expect(simQuantity('7.9')).toBe(7)
    expect(simQuantity('12')).toBe(12)
  })
})
