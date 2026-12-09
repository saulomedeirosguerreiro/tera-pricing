import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Button } from '../../components/Button'
import { TextField } from '../../components/TextField'
import { Card, CardHeader } from '../../components/ui/Card'
import { updateCompanyDetails, type Organization } from '../../lib/api/organizations'
import { friendlyError } from '../../lib/errors'
import {
  companySettingsSchema,
  type CompanySettingsInput,
} from '../../lib/validation/operationProfiles'
import { TiersEditor } from './TiersEditor'

const GRID = 'grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]'

/** owner/admin only, same gate as Branding — these fields print on every quote/PDF. */
export function CompanySection({
  organization,
  canManage,
  onSaved,
}: {
  organization: Organization
  canManage: boolean
  onSaved: () => Promise<unknown>
}) {
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<CompanySettingsInput>({
    resolver: zodResolver(companySettingsSchema),
    defaultValues: {
      name: organization.name,
      default_model_rate: organization.default_model_rate,
      default_commission_rate: organization.default_commission_rate,
      quantity_tiers: organization.quantity_tiers,
      doc_cnpj: organization.doc_cnpj,
      doc_phone: organization.doc_phone,
      doc_email: organization.doc_email,
      doc_city: organization.doc_city,
    },
  })

  if (!canManage) return null

  async function onSubmit(values: CompanySettingsInput) {
    setError(null)
    setSaved(false)
    try {
      await updateCompanyDetails(organization.id, values)
      await onSaved()
      setSaved(true)
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível salvar.'))
    }
  }

  return (
    <Card className="p-[22px]">
      <CardHeader title="Empresa e orçamento" />
      <form
        onSubmit={(e) => void handleSubmit(onSubmit)(e)}
        noValidate
        className="flex flex-col gap-5"
      >
        <div className={GRID}>
          <TextField label="Nome da empresa" error={errors.name?.message} {...register('name')} />
          <TextField label="CNPJ" error={errors.doc_cnpj?.message} {...register('doc_cnpj')} />
          <TextField
            label="E-mail"
            type="email"
            hint="Sai nos orçamentos e recebe os lembretes de vencimento do financeiro."
            error={errors.doc_email?.message}
            {...register('doc_email')}
          />
          <TextField
            label="Telefone / WhatsApp"
            error={errors.doc_phone?.message}
            {...register('doc_phone')}
          />
          <TextField
            label="Cidade / UF"
            error={errors.doc_city?.message}
            {...register('doc_city')}
          />
          <TextField
            label="Hora de modelagem (R$/h)"
            type="number"
            step="0.01"
            error={errors.default_model_rate?.message}
            {...register('default_model_rate', {
              setValueAs: (value: string) => (value === '' ? NaN : Number(value)),
            })}
          />
          <TextField
            label="Comissão sugerida para novos vendedores (%)"
            type="number"
            step="0.5"
            min={5}
            max={10}
            hint="Entre 5% e 10%. Cada vendedor tem a sua; esta vem preenchida ao cadastrar um novo."
            error={errors.default_commission_rate?.message}
            {...register('default_commission_rate', {
              setValueAs: (value: string) => (value === '' ? NaN : Number(value)),
            })}
          />
        </div>
        <Controller
          control={control}
          name="quantity_tiers"
          render={({ field }) => (
            <TiersEditor
              value={field.value}
              onChange={field.onChange}
              error={errors.quantity_tiers?.message}
            />
          )}
        />
        {error ? (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        ) : null}
        <div className="flex items-center justify-end gap-3 border-t border-divider pt-4">
          {saved ? (
            <span role="status" className="text-sm text-link">
              Salvo.
            </span>
          ) : null}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Salvar alterações'}
          </Button>
        </div>
      </form>
    </Card>
  )
}
