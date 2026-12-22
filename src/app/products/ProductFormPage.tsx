import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router'
import { Button } from '../../components/Button'
import { LoadingBlock } from '../../components/EmptyState'
import { usePageCrumb } from '../../components/layout/crumbContext'
import { SelectField, TextField } from '../../components/TextField'
import { Card, CardHeader } from '../../components/ui/Card'
import { ImageDropzone } from '../../components/ui/ImageDropzone'
import { PageBody, PageHeader } from '../../components/ui/PageHeader'
import { Segmented } from '../../components/ui/Segmented'
import { Tabs } from '../../components/ui/Tabs'
import { listOperationProfileOptions } from '../../lib/api/operationProfiles'
import { publicAssetUrl, type Organization, type Role } from '../../lib/api/organizations'
import {
  createProduct,
  getProduct,
  setProductImage,
  updateProduct,
  uploadProductImage,
  type ProductWithFilaments,
} from '../../lib/api/products'
import { friendlyError } from '../../lib/errors'
import { fitImage } from '../../lib/images'
import { useOrg } from '../../lib/org/OrgProvider'
import {
  productKind,
  productSchema,
  type ProductInput,
  type ProductKind,
} from '../../lib/validation/products'
import { FilamentsCard } from './FilamentsCard'
import { asNullableNumber, asNumber, emptyFilament, MOBILE_INPUT } from './formShared'
import { ProductMaterials } from './ProductMaterials'
import { ProductSimulator } from './ProductSimulator'
import { track } from '../../lib/analytics/ga'

const FORM_ID = 'product-panel-data'

type Tab = 'data' | 'sim'

const KIND_OPTIONS: { value: ProductKind; label: string }[] = [
  { value: 'print', label: 'Impresso' },
  { value: 'accessory', label: 'Acessório / embalagem' },
]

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
      kind: 'print',
      name: '',
      operation_profile_id: defaultProfileId,
      slice_time_raw: '',
      prep_time_raw: '',
      color_changes: 0,
      post_processing_min: 0,
      packaging_cost: 0,
      sale_price: null,
      filaments: [emptyFilament],
    }
  }
  return {
    kind: productKind(existing.kind),
    name: existing.name,
    operation_profile_id: existing.operation_profile_id ?? defaultProfileId,
    slice_time_raw: existing.slice_time_raw,
    prep_time_raw: existing.prep_time_raw,
    color_changes: existing.color_changes,
    post_processing_min: existing.post_processing_min,
    packaging_cost: existing.packaging_cost,
    sale_price: existing.sale_price,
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
  onFile: (file: File) => void
}) {
  return (
    <ImageDropzone
      variant="tile"
      label="Foto do produto"
      previewUrl={existing?.image_path ? publicAssetUrl(existing.image_path) : null}
      uploading={uploading}
      disabled={!existing}
      disabledHint="Salve o produto para enviar a foto"
      onFile={onFile}
    />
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
  const [tab, setTab] = useState<Tab>(
    existing && productKind(existing.kind) === 'print' ? 'sim' : 'data',
  )
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ProductInput>({
    resolver: zodResolver(productSchema),
    defaultValues: toFormValues(existing, profileOptions[0]?.id ?? ''),
  })
  // Acessório/embalagem não é impresso: só nome, foto e preço de venda. O tipo é escolhido na
  // criação e não muda depois (o produto já pode estar em orçamentos com o preço do tipo atual).
  const kind = useWatch({ control, name: 'kind' })
  const isAccessory = kind === 'accessory'

  function changeKind(next: ProductKind) {
    setValue('kind', next, { shouldDirty: true })
    if (next === 'accessory') setTab('data')
  }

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
        track('product_created', { kind: values.kind ?? 'print', from: 'products' })
        await queryClient.invalidateQueries({ queryKey: ['products', orgId] })
        void navigate(`/products/${created.id}`, { replace: true })
      }
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível salvar.'))
    }
  }

  async function handleImageChange(file: File) {
    if (!existing) return
    setUploading(true)
    setError(null)
    try {
      const path = await uploadProductImage(orgId, existing.id, await fitImage(file))
      await setProductImage(existing, path)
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
          <div className="hidden items-center gap-3 lg:flex">
            <Button variant="secondary" onClick={cancel}>
              Cancelar
            </Button>
            <Button type="submit" form={FORM_ID} disabled={isSubmitting}>
              {saveLabel}
            </Button>
          </div>
        }
      />

      {!existing ? (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Segmented
            label="Tipo de produto"
            options={KIND_OPTIONS}
            value={kind}
            onChange={changeKind}
            size="lg"
          />
          <p className="text-[13px] text-muted">
            {isAccessory
              ? 'Item comprado pronto, vendido por um preço fixo. Sem filamento nem tempo de impressão.'
              : 'Peça impressa: o preço é calculado pelo fatiamento e pelo modelo de operação.'}
          </p>
        </div>
      ) : null}

      {isAccessory ? null : (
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
      )}

      <div
        className={`grid items-start gap-6 ${isAccessory ? 'max-w-[820px]' : 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]'}`}
      >
        <form
          id={FORM_ID}
          role="tabpanel"
          aria-labelledby="product-tab-data"
          onSubmit={(e) => void handleSubmit(onSubmit, () => setTab('data'))(e)}
          noValidate
          className={`flex-col gap-4 lg:flex ${tab === 'data' ? 'flex' : 'hidden'}`}
        >
          <Card className="flex flex-col gap-5 p-4 sm:p-[22px] lg:flex-row">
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
              {isAccessory ? (
                <TextField
                  label="Preço de venda (R$)"
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  className={MOBILE_INPUT}
                  hint="Por unidade. É o valor que entra no orçamento."
                  error={errors.sale_price?.message}
                  {...register('sale_price', { setValueAs: asNullableNumber })}
                />
              ) : (
                <>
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
                </>
              )}
            </div>
          </Card>

          <Card className={`p-4 sm:p-[22px] ${isAccessory ? 'hidden' : ''}`}>
            <CardHeader
              title="Fatiamento"
              subtitle="Copie os valores do fatiador (Bambu Studio / Orca) para 1 peça."
            />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]">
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

          {error ? (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          ) : null}
        </form>

        {isAccessory ? null : (
          <aside
            id="product-panel-sim"
            aria-label="Simulador de preço"
            className={`lg:block ${tab === 'sim' ? 'block' : 'hidden'}`}
          >
            {existing ? (
              <ProductSimulator product={existing} role={role} />
            ) : (
              <Card className="p-5 text-sm text-muted">
                Salve o produto para ver o simulador de preço.
              </Card>
            )}
          </aside>
        )}
      </div>

      {/* Os materiais saem dos filamentos, então vêm depois deles. No celular cada um fica na aba
          de sempre: Filamentos em Dados, Materiais no Simulador. */}
      {isAccessory ? null : (
        <div className={`mt-6 lg:block ${tab === 'data' ? 'block' : 'hidden'}`}>
          <FilamentsCard
            control={control}
            register={register}
            setValue={setValue}
            errors={errors}
          />
        </div>
      )}

      {isAccessory ? null : (
        <div className={`mt-6 lg:block ${tab === 'sim' ? 'block' : 'hidden'}`}>
          <ProductMaterials control={control} />
        </div>
      )}

      <div className="h-20 lg:hidden" />
      <div className="fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom))] z-20 flex gap-3 border-t border-line-soft bg-white px-4 py-3 sm:px-8 lg:hidden">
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
