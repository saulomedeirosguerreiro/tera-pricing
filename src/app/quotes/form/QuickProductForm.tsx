import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'
import { SelectField, TextField } from '../../../components/TextField'
import { createProduct, type Product } from '../../../lib/api/products'
import {
  listOperationProfileOptions,
  type OperationProfileOption,
} from '../../../lib/api/operationProfiles'
import { parseTime } from '../../../lib/calc/parseTime'
import { friendlyError } from '../../../lib/errors'
import { minutesLabel } from '../../../lib/format'
import { productSchema, type ProductInput } from '../../../lib/validation/products'
import { asNullableNumber, asNumber, emptyFilament, MOBILE_INPUT } from '../../products/formShared'

type QuickProductFormProps = {
  formId: string
  orgId: string
  initialName: string
  onCreated: (product: Product) => void | Promise<void>
  onDirtyChange: (dirty: boolean) => void
  onSubmittingChange: (submitting: boolean) => void
}

/**
 * Cadastro rápido de produto dentro do orçamento: só o que o cálculo precisa à vista; o resto
 * (preparação, trocas de cor, pós-processamento, embalagem, suporte/purga/torre) fica recolhido.
 * Valida com o mesmo productSchema do cadastro completo.
 */
export function QuickProductForm(props: QuickProductFormProps) {
  const { data: profiles, isLoading } = useQuery({
    queryKey: ['operation-profile-options', props.orgId],
    queryFn: () => listOperationProfileOptions(props.orgId),
  })

  if (isLoading || !profiles) {
    return <p className="py-6 text-center text-sm text-muted">Carregando…</p>
  }
  if (profiles.length === 0) {
    return (
      <div className="rounded-xl bg-subtle p-4 text-sm text-muted">
        <p className="font-semibold text-ink">Falta um modelo de operação</p>
        <p className="mt-1">
          O preço de um produto depende dos custos de máquina, energia e mão de obra. Peça a um
          administrador para criar um modelo em Configurações.
        </p>
        <Link
          to="/settings?tab=profiles"
          className="mt-2 inline-block font-semibold text-link hover:text-link-hover"
        >
          Ir para Configurações →
        </Link>
      </div>
    )
  }
  return <QuickProductFields {...props} profiles={profiles} />
}

function QuickProductFields({
  formId,
  orgId,
  initialName,
  onCreated,
  onDirtyChange,
  onSubmittingChange,
  profiles,
}: QuickProductFormProps & { profiles: OperationProfileOption[] }) {
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ProductInput>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: initialName,
      operation_profile_id: profiles[0]?.id ?? '',
      units_in_slice: 1,
      max_per_plate: null,
      slice_time_raw: '',
      prep_time_raw: '0m',
      color_changes: 0,
      post_processing_min: 0,
      packaging_cost: 0,
      filaments: [{ ...emptyFilament }],
    },
  })

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange])
  useEffect(() => onSubmittingChange(isSubmitting), [isSubmitting, onSubmittingChange])

  async function onSubmit(values: ProductInput) {
    setFormError(null)
    try {
      const product = await createProduct(orgId, values)
      await onCreated(product)
    } catch (err) {
      setFormError(friendlyError(err, 'Não foi possível criar o produto.'))
    }
  }

  const sliceRaw = useWatch({ control, name: 'slice_time_raw' })
  const sliceMinutes = sliceRaw ? parseTime(sliceRaw) : 0
  const filamentErrors = errors.filaments?.[0]

  return (
    <form
      id={formId}
      noValidate
      onSubmit={(e) => {
        e.stopPropagation()
        void handleSubmit(onSubmit)(e)
      }}
      className="flex flex-col gap-4"
    >
      <p className="rounded-xl bg-mint-tint px-3.5 py-2.5 text-[13px] text-ink">
        Preencha o essencial para calcular o preço. Foto e detalhes podem ser completados depois em
        Produtos.
      </p>

      <TextField
        label="Nome do produto"
        autoComplete="off"
        autoFocus
        className={MOBILE_INPUT}
        error={errors.name?.message}
        {...register('name')}
      />

      {profiles.length > 1 ? (
        <SelectField
          label="Modelo de operação"
          className={MOBILE_INPUT}
          error={errors.operation_profile_id?.message}
          {...register('operation_profile_id')}
        >
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </SelectField>
      ) : errors.operation_profile_id ? (
        <p role="alert" className="text-sm text-bad">
          {errors.operation_profile_id.message}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <TextField
          label="Tempo de impressão"
          placeholder="ex.: 4h53m"
          autoComplete="off"
          className={MOBILE_INPUT}
          hint={sliceMinutes > 0 ? `= ${minutesLabel(sliceMinutes)}` : 'Do fatiador, por mesa'}
          error={errors.slice_time_raw?.message}
          {...register('slice_time_raw')}
        />
        <TextField
          label="Peças por impressão"
          type="number"
          step="1"
          inputMode="numeric"
          className={MOBILE_INPUT}
          error={errors.units_in_slice?.message}
          {...register('units_in_slice', { setValueAs: asNumber })}
        />
      </div>

      <fieldset className="rounded-xl border border-line-soft p-3.5">
        <legend className="px-1 text-[13px] font-semibold text-ink">Filamento</legend>
        <div className="grid grid-cols-[auto_1fr_1fr] items-start gap-3">
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-label">
            Cor
            <input
              type="color"
              aria-label="Cor do filamento"
              className="h-11 w-12 cursor-pointer rounded-lg border border-line bg-white p-1 sm:h-10"
              {...register('filaments.0.color_hex')}
            />
          </label>
          <TextField
            label="Peso (g)"
            type="number"
            step="0.01"
            inputMode="decimal"
            className={MOBILE_INPUT}
            hint="Modelo, por mesa"
            error={filamentErrors?.model_grams?.message}
            {...register('filaments.0.model_grams', { setValueAs: asNumber })}
          />
          <TextField
            label="R$/kg"
            type="number"
            step="0.01"
            inputMode="decimal"
            className={MOBILE_INPUT}
            hint="Vazio = do modelo"
            error={filamentErrors?.price_per_kg?.message}
            {...register('filaments.0.price_per_kg', { setValueAs: asNullableNumber })}
          />
        </div>
      </fieldset>

      <details className="group rounded-xl border border-line-soft">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-3.5 text-[13px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
          Mais detalhes (opcional)
          <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-90">
            ›
          </span>
        </summary>
        <div className="grid grid-cols-2 gap-3 border-t border-divider p-3.5">
          <TextField
            label="Tempo de preparação"
            placeholder="ex.: 7m16s"
            autoComplete="off"
            className={MOBILE_INPUT}
            error={errors.prep_time_raw?.message}
            {...register('prep_time_raw')}
          />
          <TextField
            label="Máximo por mesa"
            type="number"
            step="1"
            inputMode="numeric"
            className={MOBILE_INPUT}
            hint="Vazio = peças por impressão"
            error={errors.max_per_plate?.message}
            {...register('max_per_plate', { setValueAs: asNullableNumber })}
          />
          <TextField
            label="Trocas de filamento"
            type="number"
            step="1"
            inputMode="numeric"
            className={MOBILE_INPUT}
            error={errors.color_changes?.message}
            {...register('color_changes', { setValueAs: asNumber })}
          />
          <TextField
            label="Pós-processamento (min)"
            type="number"
            step="1"
            inputMode="decimal"
            className={MOBILE_INPUT}
            error={errors.post_processing_min?.message}
            {...register('post_processing_min', { setValueAs: asNumber })}
          />
          <TextField
            label="Embalagem (R$)"
            type="number"
            step="0.01"
            inputMode="decimal"
            className={MOBILE_INPUT}
            error={errors.packaging_cost?.message}
            {...register('packaging_cost', { setValueAs: asNumber })}
          />
          <TextField
            label="Suporte (g)"
            type="number"
            step="0.01"
            inputMode="decimal"
            className={MOBILE_INPUT}
            error={filamentErrors?.support_grams?.message}
            {...register('filaments.0.support_grams', { setValueAs: asNumber })}
          />
          <TextField
            label="Purga (g)"
            type="number"
            step="0.01"
            inputMode="decimal"
            className={MOBILE_INPUT}
            error={filamentErrors?.purge_grams?.message}
            {...register('filaments.0.purge_grams', { setValueAs: asNumber })}
          />
          <TextField
            label="Torre (g)"
            type="number"
            step="0.01"
            inputMode="decimal"
            className={MOBILE_INPUT}
            error={filamentErrors?.tower_grams?.message}
            {...register('filaments.0.tower_grams', { setValueAs: asNumber })}
          />
        </div>
      </details>

      {formError ? (
        <p role="alert" className="text-sm text-bad">
          {formError}
        </p>
      ) : null}
    </form>
  )
}
