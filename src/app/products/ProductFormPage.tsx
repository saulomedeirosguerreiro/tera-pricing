import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type DragEvent } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router'
import { Button } from '../../components/Button'
import { LoadingBlock } from '../../components/EmptyState'
import { Icon } from '../../components/icons'
import { usePageCrumb } from '../../components/layout/crumbContext'
import { SelectField, TextField } from '../../components/TextField'
import { Card, CardHeader } from '../../components/ui/Card'
import { PageBody, PageHeader } from '../../components/ui/PageHeader'
import { Tabs } from '../../components/ui/Tabs'
import { listOperationProfileOptions } from '../../lib/api/operationProfiles'
import { publicAssetUrl, type Organization, type Role } from '../../lib/api/organizations'
import {
  createProduct,
  getProduct,
  updateProduct,
  updateProductImagePath,
  uploadProductImage,
  type ProductWithFilaments,
} from '../../lib/api/products'
import { friendlyError } from '../../lib/errors'
import { useOrg } from '../../lib/org/OrgProvider'
import { productSchema, type ProductInput } from '../../lib/validation/products'
import { FilamentsCard } from './FilamentsCard'
import { asNullableNumber, asNumber, emptyFilament, MOBILE_INPUT } from './formShared'
import { ProductSimulator } from './ProductSimulator'

const FORM_ID = 'product-panel-data'

type Tab = 'data' | 'sim'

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
  usePageCrumb(existing?.name ?? (isEdit ? null : 'Novo produto'))

  if (!org || !activeMembership || !profileOptions || (isEdit && loadingExisting)) {
    return (
      <PageBody>
        <LoadingBlock />
      </PageBody>
    )
  }
  if (isEdit && !existing) return null

  return (
    <ProductForm
      key={existing?.id ?? 'new'}
      org={org}
      role={activeMembership.role}
      profileOptions={profileOptions}
      existing={existing}
    />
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

function ImageDrop({
  existing,
  uploading,
  onFile,
}: {
  existing?: ProductWithFilaments
  uploading: boolean
  onFile: (file: File | null) => void
}) {
  const box =
    'flex h-[120px] w-full flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border-[1.5px] border-dashed border-dash bg-subtle text-xs text-muted lg:h-[136px] lg:w-[136px]'
  if (!existing) {
    return (
      <div className={`${box} px-3 text-center`}>
        <Icon name="image" size={22} />
        Salve o produto para enviar uma imagem
      </div>
    )
  }
  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    onFile(event.dataTransfer.files[0] ?? null)
  }
  return (
    <label
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      className={`${box} relative cursor-pointer text-[15px] transition-colors hover:border-mint-dark has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-mint-dark lg:text-xs`}
    >
      {existing.image_path ? (
        <img
          src={publicAssetUrl(existing.image_path)}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : null}
      <span
        className={`relative z-10 flex flex-col items-center gap-1.5 ${existing.image_path ? 'rounded-lg bg-white/90 px-2 py-1 text-ink' : ''}`}
      >
        <Icon name="image" size={22} />
        {uploading ? 'Enviando…' : existing.image_path ? 'Trocar imagem' : 'Enviar imagem'}
      </span>
      <input
        type="file"
        accept="image/*"
        disabled={uploading}
        className="sr-only"
        aria-label="Foto do produto"
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
      />
    </label>
  )
}

function ProductForm({
  org,
  role,
  profileOptions,
  existing,
}: {
  org: Organization
  role: Role
  profileOptions: { id: string; name: string }[]
  existing?: ProductWithFilaments
}) {
  const orgId = org.id
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [tab, setTab] = useState<Tab>(existing ? 'sim' : 'data')
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProductInput>({
    resolver: zodResolver(productSchema),
    defaultValues: toFormValues(existing, profileOptions[0]?.id ?? ''),
  })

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
      await queryClient.invalidateQueries({ queryKey: ['products', orgId] })
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível enviar a foto.'))
    } finally {
      setUploading(false)
    }
  }

  const cancel = () => void navigate('/products')
  const saveLabel = isSubmitting ? 'Salvando…' : 'Salvar produto'

  return (
    <PageBody width="max-w-[1320px]">
      <PageHeader
        title={existing?.name ?? 'Novo produto'}
        actions={
          <div className="hidden items-center gap-2 lg:flex">
            <Button variant="secondary" onClick={cancel}>
              Cancelar
            </Button>
            <Button type="submit" form={FORM_ID} disabled={isSubmitting}>
              {saveLabel}
            </Button>
          </div>
        }
      />

      <div className="mb-4 lg:hidden">
        <Tabs
          label="Seções do produto"
          idPrefix="product"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'data', label: 'Dados do produto' },
            { value: 'sim', label: 'Simulador' },
          ]}
        />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <form
          id={FORM_ID}
          role="tabpanel"
          aria-labelledby="product-tab-data"
          onSubmit={(e) => void handleSubmit(onSubmit, () => setTab('data'))(e)}
          noValidate
          className={`flex-col gap-4 lg:flex ${tab === 'data' ? 'flex' : 'hidden'}`}
        >
          <Card className="flex flex-col gap-5 p-4 lg:flex-row lg:p-[22px]">
            <ImageDrop
              existing={existing}
              uploading={uploading}
              onFile={(f) => void handleImageChange(f)}
            />
            <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-2">
              <TextField
                label="Nome do produto"
                wrapperClassName="lg:col-span-2"
                className={MOBILE_INPUT}
                autoComplete="off"
                error={errors.name?.message}
                {...register('name')}
              />
              <SelectField
                label="Modelo de operação"
                className={MOBILE_INPUT}
                hint="Custos, lucro e impostos usados neste produto."
                error={errors.operation_profile_id?.message}
                {...register('operation_profile_id')}
              >
                {profileOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </SelectField>
              <TextField
                label="Embalagem (R$)"
                type="number"
                step="0.01"
                inputMode="decimal"
                className={MOBILE_INPUT}
                error={errors.packaging_cost?.message}
                {...register('packaging_cost', { setValueAs: asNumber })}
              />
            </div>
          </Card>

          <Card className="p-4 lg:p-[22px]">
            <CardHeader
              title="Fatiamento"
              subtitle="Copie os valores do fatiador (Bambu Studio / Orca) para uma mesa."
            />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]">
              <TextField
                label="Unidades neste fatiamento"
                type="number"
                step="1"
                inputMode="numeric"
                className={MOBILE_INPUT}
                error={errors.units_in_slice?.message}
                {...register('units_in_slice', { setValueAs: asNumber })}
              />
              <TextField
                label="Máximo por mesa"
                type="number"
                step="1"
                inputMode="numeric"
                className={MOBILE_INPUT}
                hint="Vazio = unidades no fatiamento"
                error={errors.max_per_plate?.message}
                {...register('max_per_plate', { setValueAs: asNullableNumber })}
              />
              <TextField
                label="Tempo total"
                placeholder="ex.: 4h53m"
                autoComplete="off"
                className={MOBILE_INPUT}
                error={errors.slice_time_raw?.message}
                {...register('slice_time_raw')}
              />
              <TextField
                label="Tempo de preparação"
                placeholder="ex.: 7m16s"
                autoComplete="off"
                className={MOBILE_INPUT}
                hint="Aceita somas: 6m16s + 15m37s"
                error={errors.prep_time_raw?.message}
                {...register('prep_time_raw')}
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
                step="0.1"
                inputMode="decimal"
                className={MOBILE_INPUT}
                error={errors.post_processing_min?.message}
                {...register('post_processing_min', { setValueAs: asNumber })}
              />
            </div>
          </Card>

          <FilamentsCard control={control} register={register} errors={errors} />

          {error ? (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          ) : null}
        </form>

        <aside
          id="product-panel-sim"
          aria-label="Simulador de preço"
          className={`lg:block ${tab === 'sim' ? 'block' : 'hidden'}`}
        >
          {existing ? (
            <ProductSimulator product={existing} role={role} organization={org} />
          ) : (
            <Card className="p-5 text-sm text-muted">
              Salve o produto para ver o simulador de preço.
            </Card>
          )}
        </aside>
      </div>

      <div className="h-20 lg:hidden" />
      <div className="fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom))] z-20 flex gap-2 border-t border-line-soft bg-white px-4 py-3 lg:hidden">
        <Button variant="secondary" size="lg" className="flex-1" onClick={cancel}>
          Cancelar
        </Button>
        <Button
          type="submit"
          form={FORM_ID}
          size="lg"
          className="flex-[1.4]"
          disabled={isSubmitting}
        >
          {saveLabel}
        </Button>
      </div>
    </PageBody>
  )
}
