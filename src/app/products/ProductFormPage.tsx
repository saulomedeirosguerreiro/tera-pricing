import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router'
import { Button } from '../../components/Button'
import { TextField } from '../../components/TextField'
import { publicAssetUrl } from '../../lib/api/organizations'
import { listOperationProfileOptions } from '../../lib/api/operationProfiles'
import { friendlyError } from '../../lib/errors'
import {
  createProduct,
  getProduct,
  updateProduct,
  updateProductImagePath,
  uploadProductImage,
  type ProductWithFilaments,
} from '../../lib/api/products'
import { useOrg } from '../../lib/org/OrgProvider'
import { productSchema, type ProductInput } from '../../lib/validation/products'
import { ProductSimulator } from './ProductSimulator'

/** See the comment on productSchema: numeric conversion happens here, not inside Zod. */
const asNumber = (value: string) => (value === '' ? NaN : Number(value))
const asNullableNumber = (value: string) => (value === '' ? null : Number(value))

const emptyFilament: ProductInput['filaments'][number] = {
  color_hex: '#9AA3B5',
  model_grams: 0,
  support_grams: 0,
  purge_grams: 0,
  tower_grams: 0,
  price_per_kg: null,
}

export default function ProductFormPage() {
  const { id } = useParams<{ id: string }>()
  const isEdit = !!id
  const { activeMembership } = useOrg()
  const org = activeMembership?.organization

  const { data: profileOptions } = useQuery({
    queryKey: ['operation-profile-options', org?.id],
    queryFn: () => listOperationProfileOptions(org!.id),
    enabled: !!org,
  })
  const { data: existing, isLoading: loadingExisting } = useQuery({
    queryKey: ['product', id],
    queryFn: () => getProduct(id!),
    enabled: isEdit,
  })

  if (!org || !profileOptions) return null
  if (isEdit && loadingExisting) return <p className="p-6 text-sm text-muted">Carregando…</p>
  if (isEdit && !existing) return null

  return (
    <div className="grid gap-6 p-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:p-0 lg:pt-6">
      <ProductForm
        key={existing?.id ?? 'new'}
        orgId={org.id}
        profileOptions={profileOptions}
        existing={existing}
      />
      {existing ? (
        <aside className="lg:sticky lg:top-6">
          <p className="mb-3 px-1 text-xs font-semibold uppercase tracking-wide text-muted">
            Simulador
          </p>
          <ProductSimulator product={existing} role={activeMembership.role} organization={org} />
        </aside>
      ) : null}
    </div>
  )
}

function toFormValues(
  existing: ProductWithFilaments | undefined,
  defaultProfileId: string,
): ProductInput {
  if (!existing) {
    return {
      name: '',
      operation_profile_id: defaultProfileId,
      units_in_slice: 1,
      max_per_plate: null,
      slice_time_raw: '',
      prep_time_raw: '',
      color_changes: 0,
      post_processing_min: 0,
      packaging_cost: 0,
      filaments: [emptyFilament],
    }
  }
  return {
    name: existing.name,
    operation_profile_id: existing.operation_profile_id,
    units_in_slice: existing.units_in_slice,
    max_per_plate: existing.max_per_plate,
    slice_time_raw: existing.slice_time_raw,
    prep_time_raw: existing.prep_time_raw,
    color_changes: existing.color_changes,
    post_processing_min: existing.post_processing_min,
    packaging_cost: existing.packaging_cost,
    filaments: existing.filaments.map((f) => ({
      id: f.id,
      color_hex: f.color_hex,
      model_grams: f.model_grams,
      support_grams: f.support_grams,
      purge_grams: f.purge_grams,
      tower_grams: f.tower_grams,
      price_per_kg: f.price_per_kg,
    })),
  }
}

function ProductForm({
  orgId,
  profileOptions,
  existing,
}: {
  orgId: string
  profileOptions: { id: string; name: string }[]
  existing?: ProductWithFilaments
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProductInput>({
    resolver: zodResolver(productSchema),
    defaultValues: toFormValues(existing, profileOptions[0]?.id ?? ''),
  })
  const { fields, append, remove } = useFieldArray({ control, name: 'filaments' })

  async function onSubmit(values: ProductInput) {
    setError(null)
    try {
      if (existing) {
        await updateProduct(existing.id, values)
        await queryClient.invalidateQueries({ queryKey: ['product', existing.id] })
        await queryClient.invalidateQueries({ queryKey: ['products', orgId] })
        void navigate('/products')
      } else {
        const created = await createProduct(orgId, values)
        await queryClient.invalidateQueries({ queryKey: ['products', orgId] })
        void navigate(`/products/${created.id}`, { replace: true })
      }
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível salvar.'))
    }
  }

  async function handleImageChange(file: File | null) {
    if (!file || !existing) return
    setUploading(true)
    setError(null)
    try {
      const path = await uploadProductImage(orgId, existing.id, file)
      await updateProductImagePath(existing.id, path)
      await queryClient.invalidateQueries({ queryKey: ['product', existing.id] })
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível enviar a foto.'))
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="mb-6 font-display text-2xl font-bold text-ink">
        {existing ? 'Editar produto' : 'Novo produto'}
      </h1>
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} noValidate className="space-y-5">
        <section className="rounded-2xl border border-line bg-card p-5">
          <div className="flex items-center gap-4">
            {existing ? (
              existing.image_path ? (
                <img
                  src={publicAssetUrl(existing.image_path)}
                  alt=""
                  className="h-16 w-16 rounded-lg border border-line object-contain"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed border-line text-xs text-muted">
                  sem foto
                </div>
              )
            ) : null}
            <div className="flex-1">
              <TextField
                label="Nome do produto"
                error={errors.name?.message}
                {...register('name')}
              />
            </div>
          </div>
          {existing ? (
            <label className="mt-3 flex flex-col gap-1 text-sm font-medium text-muted">
              Foto do produto
              <input
                type="file"
                accept="image/*"
                disabled={uploading}
                onChange={(e) => void handleImageChange(e.target.files?.[0] ?? null)}
              />
            </label>
          ) : (
            <p className="mt-3 text-xs text-muted">Salve o produto para poder enviar uma foto.</p>
          )}
          <label className="mt-4 flex max-w-sm flex-col gap-1 text-sm font-medium text-muted">
            Modelo de operação
            <select
              className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
              {...register('operation_profile_id')}
            >
              {profileOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted">
              Custos, lucro e impostos usados neste produto.
            </span>
            {errors.operation_profile_id ? (
              <span className="text-xs text-bad">{errors.operation_profile_id.message}</span>
            ) : null}
          </label>
        </section>

        <section className="rounded-2xl border border-line bg-card p-5">
          <h2 className="mb-1 text-sm font-semibold text-ink">
            Filamento por cor (gramas do fatiador)
          </h2>
          <p className="mb-3 text-xs text-muted">
            Copie a linha de gramas de cada filamento em &quot;Resultado do fatiamento&quot;. Purga
            e Torre são desperdício de troca de cor e não dividem entre as peças da mesma mesa.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th scope="col" className="pb-2"></th>
                  <th scope="col" className="pb-2">
                    Peça (g)
                  </th>
                  <th scope="col" className="pb-2">
                    Suporte (g)
                  </th>
                  <th scope="col" className="pb-2">
                    Purga (g)
                  </th>
                  <th scope="col" className="pb-2">
                    Torre (g)
                  </th>
                  <th scope="col" className="pb-2">
                    R$/kg
                  </th>
                  <th scope="col" className="pb-2"></th>
                </tr>
              </thead>
              <tbody>
                {fields.map((field, index) => (
                  <tr key={field.id} className="border-t border-line/60">
                    <td className="py-1 pr-2">
                      <input
                        type="color"
                        aria-label={`Cor do filamento ${index + 1}`}
                        {...register(`filaments.${index}.color_hex`)}
                      />
                    </td>
                    <td className="py-1 pr-2">
                      <input
                        className="w-20 rounded-lg border border-line px-2 py-1 text-right"
                        type="number"
                        step="0.01"
                        {...register(`filaments.${index}.model_grams`, { setValueAs: asNumber })}
                      />
                    </td>
                    <td className="py-1 pr-2">
                      <input
                        className="w-20 rounded-lg border border-line px-2 py-1 text-right"
                        type="number"
                        step="0.01"
                        {...register(`filaments.${index}.support_grams`, { setValueAs: asNumber })}
                      />
                    </td>
                    <td className="py-1 pr-2">
                      <input
                        className="w-20 rounded-lg border border-line bg-warn/10 px-2 py-1 text-right"
                        type="number"
                        step="0.01"
                        {...register(`filaments.${index}.purge_grams`, { setValueAs: asNumber })}
                      />
                    </td>
                    <td className="py-1 pr-2">
                      <input
                        className="w-20 rounded-lg border border-line bg-warn/10 px-2 py-1 text-right"
                        type="number"
                        step="0.01"
                        {...register(`filaments.${index}.tower_grams`, { setValueAs: asNumber })}
                      />
                    </td>
                    <td className="py-1 pr-2">
                      <input
                        className="w-24 rounded-lg border border-line px-2 py-1 text-right"
                        type="number"
                        step="0.01"
                        placeholder="padrão"
                        {...register(`filaments.${index}.price_per_kg`, {
                          setValueAs: asNullableNumber,
                        })}
                      />
                    </td>
                    <td className="py-1">
                      <button
                        type="button"
                        className="text-muted hover:text-bad"
                        onClick={() => remove(index)}
                        aria-label="Remover filamento"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {errors.filaments?.message ? (
            <p className="mt-2 text-xs text-bad">{errors.filaments.message}</p>
          ) : null}
          <p className="mt-1 text-xs text-muted">
            R$/kg vazio usa o preço padrão do modelo de operação.
          </p>
          <Button
            type="button"
            variant="ghost"
            className="mt-2"
            onClick={() => append(emptyFilament)}
          >
            + Filamento
          </Button>
        </section>

        <section className="rounded-2xl border border-line bg-card p-5">
          <h2 className="mb-3 text-sm font-semibold text-ink">Tempo e trocas</h2>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Tempo total"
              placeholder="ex.: 4h53m"
              error={errors.slice_time_raw?.message}
              {...register('slice_time_raw')}
            />
            <TextField
              label="Tempo de preparação"
              placeholder="ex.: 7m16s ou 6m16s + 15m37s"
              error={errors.prep_time_raw?.message}
              {...register('prep_time_raw')}
            />
            <TextField
              label="Trocas de filamento"
              type="number"
              step="1"
              error={errors.color_changes?.message}
              {...register('color_changes', { setValueAs: asNumber })}
            />
            <TextField
              label="Unidades neste fatiamento"
              type="number"
              step="1"
              error={errors.units_in_slice?.message}
              {...register('units_in_slice', { setValueAs: asNumber })}
            />
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-card p-5">
          <h2 className="mb-3 text-sm font-semibold text-ink">Produção em lote e acabamento</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <TextField
              label="Máximo por mesa"
              type="number"
              step="1"
              placeholder="vazio = unidades no fatiamento"
              error={errors.max_per_plate?.message}
              {...register('max_per_plate', { setValueAs: asNullableNumber })}
            />
            <TextField
              label="Pós-processamento (min)"
              type="number"
              step="0.1"
              error={errors.post_processing_min?.message}
              {...register('post_processing_min', { setValueAs: asNumber })}
            />
            <TextField
              label="Embalagem (R$)"
              type="number"
              step="0.01"
              error={errors.packaging_cost?.message}
              {...register('packaging_cost', { setValueAs: asNumber })}
            />
          </div>
        </section>

        {error ? <p className="text-sm text-bad">{error}</p> : null}
        <div className="flex gap-3">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Salvar produto'}
          </Button>
          <Button type="button" variant="ghost" onClick={() => void navigate('/products')}>
            Cancelar
          </Button>
        </div>
      </form>
    </div>
  )
}
