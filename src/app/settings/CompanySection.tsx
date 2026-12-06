import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '../../components/Button'
import { TextField } from '../../components/TextField'
import { updateCompanyDetails, type Organization } from '../../lib/api/organizations'
import { friendlyError } from '../../lib/errors'
import {
  companySettingsSchema,
  type CompanySettingsInput,
} from '../../lib/validation/operationProfiles'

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
    formState: { errors, isSubmitting },
  } = useForm<CompanySettingsInput>({
    resolver: zodResolver(companySettingsSchema),
    defaultValues: {
      name: organization.name,
      default_model_rate: organization.default_model_rate,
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
    <section className="mb-6 rounded-2xl border border-line bg-card p-5">
      <h2 className="mb-3 text-sm font-semibold text-ink">Empresa e orçamento</h2>
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} noValidate className="space-y-4">
        <TextField label="Nome da empresa" error={errors.name?.message} {...register('name')} />
        <div className="grid grid-cols-2 gap-3">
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
            label="Faixas de quantidade da tabela B2B"
            error={errors.quantity_tiers?.message}
            {...register('quantity_tiers')}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <TextField label="CNPJ" error={errors.doc_cnpj?.message} {...register('doc_cnpj')} />
          <TextField
            label="Telefone / WhatsApp"
            error={errors.doc_phone?.message}
            {...register('doc_phone')}
          />
          <TextField label="E-mail" error={errors.doc_email?.message} {...register('doc_email')} />
          <TextField
            label="Cidade / UF"
            error={errors.doc_city?.message}
            {...register('doc_city')}
          />
        </div>
        {error ? <p className="text-sm text-bad">{error}</p> : null}
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Salvar'}
          </Button>
          {saved ? <span className="text-sm text-mint-dark">Salvo.</span> : null}
        </div>
      </form>
    </section>
  )
}
