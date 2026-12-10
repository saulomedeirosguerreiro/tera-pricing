import { zodResolver } from '@hookform/resolvers/zod'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useForm } from 'react-hook-form'
import { afterEach, describe, expect, it } from 'vitest'
import { productSchema, type ProductInput } from '../../lib/validation/products'
import { FilamentsCard } from './FilamentsCard'
import { emptyFilament } from './formShared'

function baseValues(filaments = [emptyFilament]): ProductInput {
  return {
    kind: 'print',
    name: 'Vaso',
    operation_profile_id: 'p1',
    slice_time_raw: '1h',
    prep_time_raw: '',
    color_changes: 0,
    post_processing_min: 0,
    packaging_cost: 0,
    sale_price: null,
    filaments,
  }
}

function Host({ filaments }: { filaments?: ProductInput['filaments'] }) {
  const {
    control,
    register,
    setValue,
    reset,
    watch,
    formState: { errors },
  } = useForm<ProductInput>({
    resolver: zodResolver(productSchema),
    defaultValues: baseValues(filaments),
  })
  return (
    <>
      <FilamentsCard control={control} register={register} setValue={setValue} errors={errors} />
      <button
        type="button"
        onClick={() => reset(baseValues([{ ...emptyFilament, model_grams: 12.5 }]))}
      >
        Recarregar
      </button>
      <pre data-testid="probe">{JSON.stringify(watch('filaments'))}</pre>
    </>
  )
}

const probe = () =>
  JSON.parse(screen.getByTestId('probe').textContent ?? '[]') as ProductInput['filaments']
const modelo = (n = 1) => screen.getByLabelText(`Modelo (g) do filamento ${n}`)
const preco = (n = 1) => screen.getByLabelText(`R$/kg do filamento ${n}`)

afterEach(cleanup)

describe('FilamentsCard', () => {
  it('campo zerado aparece vazio e digitar 5 grava 5, não 0.005', async () => {
    render(<Host />)
    expect(modelo()).toHaveValue('')
    await userEvent.type(modelo(), '5')
    expect(probe()[0].model_grams).toBe(5)
  })

  it('formata com vírgula e duas casas ao sair do campo', async () => {
    render(<Host />)
    await userEvent.type(modelo(), '5')
    await userEvent.tab()
    expect(modelo()).toHaveValue('5,00')
  })

  it('aceita vírgula sem reformatar no meio da digitação', async () => {
    render(<Host />)
    await userEvent.type(modelo(), '3,45')
    expect(modelo()).toHaveValue('3,45')
    expect(probe()[0].model_grams).toBe(3.45)
  })

  it('aceita separador de milhar', async () => {
    render(<Host />)
    await userEvent.type(modelo(), '1.234,56')
    expect(probe()[0].model_grams).toBe(1234.56)
  })

  it('não completa casas decimais enquanto digita', async () => {
    render(<Host />)
    await userEvent.type(modelo(), '0,0')
    expect(modelo()).toHaveValue('0,0')
  })

  it('reflete mudança externa do formulário', async () => {
    render(<Host />)
    await userEvent.click(screen.getByRole('button', { name: 'Recarregar' }))
    expect(modelo()).toHaveValue('12,50')
  })

  it('texto inválido volta ao último valor válido ao sair', async () => {
    render(<Host />)
    await userEvent.type(modelo(), '1,,2')
    await userEvent.tab()
    expect(modelo()).toHaveValue('1,00')
    expect(probe()[0].model_grams).toBe(1)
  })

  it('R$/kg aceita vírgula e volta a null quando limpo', async () => {
    render(<Host />)
    await userEvent.type(preco(), '89,90')
    expect(probe()[0].price_per_kg).toBe(89.9)
    await userEvent.clear(preco())
    await userEvent.tab()
    expect(probe()[0].price_per_kg).toBeNull()
    expect(preco()).toHaveValue('')
  })

  it('acompanha a reindexação ao remover uma linha', async () => {
    render(
      <Host
        filaments={[
          { ...emptyFilament, model_grams: 1 },
          { ...emptyFilament, model_grams: 2 },
          { ...emptyFilament, model_grams: 3 },
        ]}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Remover filamento 2' }))
    expect(modelo(1)).toHaveValue('1,00')
    expect(modelo(2)).toHaveValue('3,00')
  })
})
