import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '../../components/Button'
import { TextField } from '../../components/TextField'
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
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const { data: profiles, isLoading } = useQuery({
    queryKey: ['operation-profiles', orgId],
    queryFn: () => listOperationProfiles(orgId),
    enabled: canManage,
  })

  if (!canManage) return null

  async function invalidate() {
    await queryClient.invalidateQueries({ queryKey: ['operation-profiles', orgId] })
  }

  async function handleNew() {
    const created = await createOperationProfile(orgId)
    await invalidate()
    setSelectedId(created.id)
  }

  async function handleDuplicate(profile: OperationProfile) {
    const created = await duplicateOperationProfile(profile)
    await invalidate()
    setSelectedId(created.id)
  }

  async function handleDelete(profile: OperationProfile, total: number) {
    setActionError(null)
    if (total < 2) {
      setActionError('Mantenha pelo menos um modelo de operação.')
      return
    }
    if (!window.confirm(`Excluir o modelo "${profile.name}"?`)) return
    try {
      await deleteOperationProfile(profile.id, orgId)
      await invalidate()
      setSelectedId(null)
    } catch (err) {
      setActionError(friendlyError(err, 'Não foi possível excluir.'))
    }
  }

  const selected = profiles?.find((p) => p.id === selectedId) ?? profiles?.[0] ?? null

  return (
    <section className="mb-6 rounded-2xl border border-line bg-card p-5">
      <h2 className="mb-1 text-sm font-semibold text-ink">Modelos de operação</h2>
      <p className="mb-3 text-sm text-muted">
        Crie um modelo para cada forma de produzir (outra impressora, outro filamento, outra
        margem). Cada produto escolhe o seu modelo na página dele.
      </p>

      {isLoading || !profiles ? (
        <p className="text-sm text-muted">Carregando…</p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            {profiles.map((profile) => (
              <button
                key={profile.id}
                type="button"
                onClick={() => setSelectedId(profile.id)}
                className={
                  profile.id === (selected?.id ?? '')
                    ? 'rounded-lg bg-ink px-3 py-1.5 text-sm font-medium text-white'
                    : 'rounded-lg border border-line px-3 py-1.5 text-sm text-ink hover:border-ink-3'
                }
              >
                {profile.name}
              </button>
            ))}
          </div>
          <div className="mb-4 flex gap-2">
            <Button variant="ghost" onClick={() => void handleNew()}>
              + Novo modelo
            </Button>
            {selected ? (
              <>
                <Button variant="ghost" onClick={() => void handleDuplicate(selected)}>
                  Duplicar
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => void handleDelete(selected, profiles.length)}
                >
                  Excluir
                </Button>
              </>
            ) : null}
          </div>
          {actionError ? <p className="mb-3 text-sm text-bad">{actionError}</p> : null}
          {selected ? (
            <ProfileForm key={selected.id} profile={selected} onSaved={() => void invalidate()} />
          ) : null}
        </>
      )}
    </section>
  )
}

function ProfileForm({ profile, onSaved }: { profile: OperationProfile; onSaved: () => void }) {
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    watch,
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

  return (
    <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} noValidate className="space-y-5">
      <TextField label="Nome do modelo" error={errors.name?.message} {...register('name')} />

      <fieldset className="rounded-xl border border-line p-4">
        <legend className="px-1 text-sm font-semibold text-ink">Material e energia</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <TextField
            label="Filamento (padrão) R$/kg"
            type="number"
            step="0.01"
            error={errors.filament_price_kg?.message}
            {...register('filament_price_kg', { setValueAs: asNumber })}
          />
          <TextField
            label="Energia elétrica R$/kWh"
            type="number"
            step="0.01"
            error={errors.kwh_price?.message}
            {...register('kwh_price', { setValueAs: asNumber })}
          />
          <TextField
            label="Consumo da impressora (W)"
            type="number"
            step="1"
            error={errors.printer_watts?.message}
            {...register('printer_watts', { setValueAs: asNumber })}
          />
        </div>
      </fieldset>

      <fieldset className="rounded-xl border border-line p-4">
        <legend className="px-1 text-sm font-semibold text-ink">Máquina</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <TextField
            label="Preço da impressora + AMS (R$)"
            type="number"
            step="0.01"
            error={errors.printer_price?.message}
            {...register('printer_price', { setValueAs: asNumber })}
          />
          <TextField
            label="Vida útil estimada (h)"
            type="number"
            step="1"
            error={errors.printer_life_hours?.message}
            {...register('printer_life_hours', { setValueAs: asNumber })}
          />
          <TextField
            label="Manutenção (R$/h)"
            type="number"
            step="0.01"
            error={errors.maintenance_hour?.message}
            {...register('maintenance_hour', { setValueAs: asNumber })}
          />
          <TextField
            label="Tempo por troca de cor (s)"
            type="number"
            step="1"
            error={errors.swap_seconds?.message}
            {...register('swap_seconds', { setValueAs: asNumber })}
          />
          <TextField
            label="Impressoras"
            type="number"
            step="1"
            error={errors.machines?.message}
            {...register('machines', { setValueAs: asNumber })}
          />
          <TextField
            label="Horas de produção por dia"
            type="number"
            step="0.1"
            error={errors.hours_per_day?.message}
            {...register('hours_per_day', { setValueAs: asNumber })}
          />
        </div>
      </fieldset>

      <fieldset className="rounded-xl border border-line p-4">
        <legend className="px-1 text-sm font-semibold text-ink">Mão de obra e perdas</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <TextField
            label="Valor da sua hora (R$/h)"
            type="number"
            step="0.01"
            error={errors.labor_rate_hour?.message}
            {...register('labor_rate_hour', { setValueAs: asNumber })}
          />
          <TextField
            label="Preparo por mesa (min)"
            type="number"
            step="1"
            error={errors.plate_setup_min?.message}
            {...register('plate_setup_min', { setValueAs: asNumber })}
          />
          <TextField
            label="Atendimento por pedido (min)"
            type="number"
            step="1"
            error={errors.order_setup_min?.message}
            {...register('order_setup_min', { setValueAs: asNumber })}
          />
          <TextField
            label="Taxa de falha (%)"
            type="number"
            step="0.1"
            error={errors.fail_rate_pct?.message}
            {...register('fail_rate_pct', { setValueAs: asNumber })}
          />
        </div>
      </fieldset>

      <fieldset className="rounded-xl border border-line p-4">
        <legend className="px-1 text-sm font-semibold text-ink">Lucro</legend>
        <label className="mb-3 flex max-w-sm flex-col gap-1 text-sm font-medium text-muted">
          Como calcular o lucro
          <select
            className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
            {...register('price_mode')}
          >
            <option value="cascade">Garantia + lucro sobre o custo</option>
            <option value="margin">Margem única sobre o preço de venda</option>
          </select>
        </label>
        {priceMode === 'margin' ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <TextField
              label="Margem de lucro (%)"
              type="number"
              step="0.1"
              error={errors.margin_pct?.message}
              {...register('margin_pct', { setValueAs: asNumber })}
            />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <TextField
              label="Garantia sobre o custo (%)"
              type="number"
              step="0.1"
              error={errors.guard_pct?.message}
              {...register('guard_pct', { setValueAs: asNumber })}
            />
            <TextField
              label="Lucro (%)"
              type="number"
              step="0.1"
              error={errors.profit_pct?.message}
              {...register('profit_pct', { setValueAs: asNumber })}
            />
            <label className="mb-3 flex flex-col gap-1 text-sm font-medium text-muted">
              Impostos e taxas
              <select
                className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
                {...register('tax_on_top')}
              >
                <option value="no">Saem do lucro</option>
                <option value="yes">Somados ao preço</option>
              </select>
            </label>
          </div>
        )}
      </fieldset>

      <fieldset className="rounded-xl border border-line p-4">
        <legend className="px-1 text-sm font-semibold text-ink">Preço de venda</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <TextField
            label="Impostos (%)"
            type="number"
            step="0.1"
            error={errors.tax_pct?.message}
            {...register('tax_pct', { setValueAs: asNumber })}
          />
          <TextField
            label="Taxas de pagamento (%)"
            type="number"
            step="0.1"
            error={errors.fees_pct?.message}
            {...register('fees_pct', { setValueAs: asNumber })}
          />
          <TextField
            label="Comissão de vendas (%)"
            type="number"
            step="0.1"
            error={errors.commission_pct?.message}
            {...register('commission_pct', { setValueAs: asNumber })}
          />
          <label className="mb-3 flex flex-col gap-1 text-sm font-medium text-muted">
            Arredondar preço para cima
            <select
              className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
              {...register('round_step', { setValueAs: asNumber })}
            >
              {ROUND_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <TextField
            label="Markup do revendedor (×)"
            type="number"
            step="0.1"
            error={errors.reseller_markup?.message}
            {...register('reseller_markup', { setValueAs: asNumber })}
          />
        </div>
      </fieldset>

      {error ? <p className="text-sm text-bad">{error}</p> : null}
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Salvando…' : 'Salvar modelo'}
        </Button>
        {saved ? <span className="text-sm text-mint-dark">Salvo.</span> : null}
      </div>
    </form>
  )
}
