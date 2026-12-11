import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useSearchParams } from 'react-router'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../../components/EmptyState'
import { SelectField, TextField } from '../../components/TextField'
import { Card, CardHeader } from '../../components/ui/Card'
import { Segmented } from '../../components/ui/Segmented'
import { listProducts } from '../../lib/api/products'
import { friendlyError } from '../../lib/errors'
import {
  createOperationProfile,
  deleteOperationProfile,
  duplicateOperationProfile,
  listOperationProfiles,
  updateOperationProfile,
  type OperationProfile,
} from '../../lib/api/operationProfiles'
import {
  operationProfileSchema,
  type OperationProfileInput,
} from '../../lib/validation/operationProfiles'
import { useConfirm } from '../../components/ui/ConfirmDialog'

/** register(..., { setValueAs: asNumber }) for every numeric field — see the comment on
 * operationProfileSchema for why plain z.number() + setValueAs replaces z.coerce.number() here. */
const asNumber = (value: string) => (value === '' ? NaN : Number(value))

const ROUND_OPTIONS: [number, string][] = [
  [0, 'Sem arredondar'],
  [0.05, 'R$ 0,05'],
  [0.1, 'R$ 0,10'],
  [0.5, 'R$ 0,50'],
  [1, 'R$ 1,00'],
]

function toFormValues(profile: OperationProfile): OperationProfileInput {
  return {
    name: profile.name,
    filament_price_kg: profile.filament_price_kg,
    kwh_price: profile.kwh_price,
    printer_watts: profile.printer_watts,
    printer_price: profile.printer_price,
    printer_life_hours: profile.printer_life_hours,
    maintenance_hour: profile.maintenance_hour,
    swap_seconds: profile.swap_seconds,
    machines: profile.machines,
    hours_per_day: profile.hours_per_day,
    labor_rate_hour: profile.labor_rate_hour,
    plate_setup_min: profile.plate_setup_min,
    order_setup_min: profile.order_setup_min,
    fail_rate_pct: profile.fail_rate_pct,
    price_mode: profile.price_mode === 'margin' ? 'margin' : 'cascade',
    guard_pct: profile.guard_pct,
    profit_pct: profile.profit_pct,
    tax_on_top: profile.tax_on_top === 'yes' ? 'yes' : 'no',
    margin_pct: profile.margin_pct,
    tax_pct: profile.tax_pct,
    fees_pct: profile.fees_pct,
    commission_pct: profile.commission_pct,
    round_step: profile.round_step,
    reseller_markup: profile.reseller_markup,
  }
}

/** owner/admin only — operator never reaches this component (RLS would deny the read anyway). */
export function OperationProfilesSection({
  orgId,
  canManage,
}: {
  orgId: string
  canManage: boolean
}) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [params, setParams] = useSearchParams()
  const [actionError, setActionError] = useState<string | null>(null)
  const selectedId = params.get('profile')

  const profilesQuery = useQuery({
    queryKey: ['operation-profiles', orgId],
    queryFn: () => listOperationProfiles(orgId),
    enabled: canManage,
  })
  const productsQuery = useQuery({
    queryKey: ['products', orgId],
    queryFn: () => listProducts(orgId),
    enabled: canManage,
  })

  if (!canManage) return null

  const profiles = profilesQuery.data
  const productCount = (profileId: string) =>
    productsQuery.data?.filter((p) => p.operation_profile_id === profileId).length ?? 0

  function select(id: string) {
    const next = new URLSearchParams(params)
    next.set('profile', id)
    setParams(next, { replace: true })
  }

  async function invalidate() {
    await queryClient.invalidateQueries({ queryKey: ['operation-profiles', orgId] })
  }

  async function handleNew() {
    const created = await createOperationProfile(orgId)
    await invalidate()
    select(created.id)
  }

  async function handleDuplicate(profile: OperationProfile) {
    const created = await duplicateOperationProfile(profile)
    await invalidate()
    select(created.id)
  }

  async function handleDelete(profile: OperationProfile, total: number) {
    setActionError(null)
    if (total < 2) {
      setActionError('Mantenha pelo menos um modelo de operação.')
      return
    }
    const ok = await confirm({
      title: `Excluir o modelo "${profile.name}"?`,
      confirmLabel: 'Excluir modelo',
      danger: true,
    })
    if (!ok) return
    try {
      await deleteOperationProfile(profile.id, orgId)
      await invalidate()
      const next = new URLSearchParams(params)
      next.delete('profile')
      setParams(next, { replace: true })
    } catch (err) {
      setActionError(friendlyError(err, 'Não foi possível excluir.'))
    }
  }

  if (profilesQuery.isLoading) return <LoadingBlock />
  if (profilesQuery.isError || !profiles) {
    return <ErrorState onRetry={() => void profilesQuery.refetch()} />
  }
  if (profiles.length === 0) {
    return (
      <EmptyState
        icon="sliders"
        title="Nenhum modelo de operação."
        action={<Button onClick={() => void handleNew()}>+ Novo modelo</Button>}
      />
    )
  }

  const selected = profiles.find((p) => p.id === selectedId) ?? profiles[0]

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-5">
      <section
        aria-label="Modelos"
        className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-8 sm:px-8 lg:mx-0 lg:w-[260px] lg:shrink-0 lg:flex-col lg:overflow-visible lg:px-0"
      >
        {profiles.map((profile, index) => {
          const active = profile.id === selected.id
          return (
            <button
              key={profile.id}
              type="button"
              aria-pressed={active}
              onClick={() => select(profile.id)}
              className={`min-w-[190px] shrink-0 rounded-xl bg-white p-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark lg:min-w-0 ${active ? 'border-[1.5px] border-mint-dark' : 'border border-line-soft hover:border-dash'}`}
            >
              <span className="block truncate text-sm font-semibold text-ink">{profile.name}</span>
              <span className="mt-0.5 block text-xs text-muted">
                {productCount(profile.id)} {productCount(profile.id) === 1 ? 'produto' : 'produtos'}
                {index === 0 ? ' · em uso' : ''}
              </span>
            </button>
          )
        })}
        <button
          type="button"
          onClick={() => void handleNew()}
          className="h-11 min-w-[150px] shrink-0 rounded-xl border-[1.5px] border-dashed border-dash text-[13px] font-semibold text-ink-2 hover:border-ink-3 focus-visible:outline-2 focus-visible:outline-mint-dark lg:min-w-0"
        >
          + Novo modelo
        </button>
      </section>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="max-w-xl text-[13px] text-muted">
            Crie um modelo para cada forma de produzir (outra impressora, outro filamento, outra
            margem). Cada produto escolhe o seu modelo na página dele.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" size="sm" onClick={() => void handleDuplicate(selected)}>
              Duplicar
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => void handleDelete(selected, profiles.length)}
            >
              Excluir
            </Button>
          </div>
        </div>
        {actionError ? (
          <p role="alert" className="text-sm text-bad">
            {actionError}
          </p>
        ) : null}
        <ProfileForm key={selected.id} profile={selected} onSaved={() => void invalidate()} />
      </div>
    </div>
  )
}

const GRID = 'grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(190px,1fr))]'
const NUM = 'text-base sm:text-sm'

function ProfileForm({ profile, onSaved }: { profile: OperationProfile; onSaved: () => void }) {
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<OperationProfileInput>({
    resolver: zodResolver(operationProfileSchema),
    defaultValues: toFormValues(profile),
  })
  const priceMode = watch('price_mode')

  async function onSubmit(values: OperationProfileInput) {
    setError(null)
    setSaved(false)
    try {
      await updateOperationProfile(profile.id, values)
      onSaved()
      setSaved(true)
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível salvar.'))
    }
  }

  const num = (
    name: Exclude<keyof OperationProfileInput, 'name' | 'price_mode' | 'tax_on_top' | 'round_step'>,
    label: string,
    step: string,
  ) => (
    <TextField
      label={label}
      type="number"
      step={step}
      className={NUM}
      error={errors[name]?.message}
      {...register(name, { setValueAs: asNumber })}
    />
  )

  return (
    <form
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      noValidate
      className="flex flex-col gap-4"
    >
      <Card className="p-[22px]">
        <CardHeader
          title="Máquina e energia"
          subtitle="Usado para o custo de energia e desgaste por hora de impressão."
        />
        <div className={GRID}>
          <TextField
            label="Nome do modelo"
            className={NUM}
            error={errors.name?.message}
            {...register('name')}
          />
          {num('machines', 'Impressoras', '1')}
          {num('printer_price', 'Preço da impressora + AMS (R$)', '0.01')}
          {num('printer_life_hours', 'Vida útil estimada (h)', '1')}
          {num('printer_watts', 'Consumo da impressora (W)', '1')}
          {num('kwh_price', 'Energia elétrica R$/kWh', '0.01')}
          {num('maintenance_hour', 'Manutenção (R$/h)', '0.01')}
          {num('filament_price_kg', 'Filamento (padrão) R$/kg', '0.01')}
        </div>
      </Card>

      <Card className="p-[22px]">
        <CardHeader title="Tempo, trocas e mão de obra" />
        <div className={GRID}>
          {num('hours_per_day', 'Horas de produção por dia', '0.1')}
          {num('swap_seconds', 'Tempo por troca de cor (s)', '1')}
          {num('labor_rate_hour', 'Valor da sua hora (R$/h)', '0.01')}
          {num('plate_setup_min', 'Preparo por impressão (min)', '1')}
          {num('order_setup_min', 'Atendimento por peça (min)', '1')}
          {num('fail_rate_pct', 'Taxa de falha (%)', '0.1')}
        </div>
      </Card>

      <Card className="p-[22px]">
        <CardHeader
          title="Formação de preço"
          action={
            <Segmented
              label="Modo de preço"
              tone="light"
              value={priceMode}
              onChange={(value) => setValue('price_mode', value, { shouldDirty: true })}
              options={[
                { value: 'cascade', label: 'Cascata' },
                { value: 'margin', label: 'Margem sobre o preço' },
              ]}
            />
          }
        />
        <div className={GRID}>
          {priceMode === 'margin' ? (
            num('margin_pct', 'Margem de lucro (%)', '0.1')
          ) : (
            <>
              {num('guard_pct', 'Garantia sobre o custo (%)', '0.1')}
              {num('profit_pct', 'Lucro (%)', '0.1')}
              <SelectField label="Impostos e taxas" className={NUM} {...register('tax_on_top')}>
                <option value="no">Saem do lucro</option>
                <option value="yes">Somados ao preço</option>
              </SelectField>
            </>
          )}
          {num('tax_pct', 'Impostos (%)', '0.1')}
          {num('fees_pct', 'Taxas de pagamento (%)', '0.1')}
          {num('commission_pct', 'Comissão de vendas (%)', '0.1')}
          <SelectField
            label="Arredondar preço para cima"
            className={NUM}
            {...register('round_step', { setValueAs: asNumber })}
          >
            {ROUND_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
          {num('reseller_markup', 'Markup do revendedor (×)', '0.1')}
        </div>
      </Card>

      {error ? (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      ) : null}
      <div className="flex items-center justify-end gap-3">
        {saved ? (
          <span role="status" className="text-sm text-link">
            Salvo.
          </span>
        ) : null}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Salvando…' : 'Salvar modelo'}
        </Button>
      </div>
    </form>
  )
}
