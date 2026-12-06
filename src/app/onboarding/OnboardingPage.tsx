import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useNavigate } from 'react-router'
import { AuthCard } from '../../components/AuthCard'
import { Button } from '../../components/Button'
import { LoadingScreen } from '../../components/LoadingScreen'
import { TextField } from '../../components/TextField'
import { createOrganization } from '../../lib/api/organizations'
import { friendlyError } from '../../lib/errors'
import { useOrg } from '../../lib/org/OrgProvider'
import { onboardingSchema, type OnboardingInput } from '../../lib/validation/auth'

export default function OnboardingPage() {
  const navigate = useNavigate()
  const { memberships, loading, setActiveOrgId, refetch } = useOrg()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingInput>({ resolver: zodResolver(onboardingSchema) })

  if (loading) return <LoadingScreen />
  // Someone who already belongs to an org has nothing to do here.
  if (memberships.length > 0) return <Navigate to="/" replace />

  async function onSubmit(values: OnboardingInput) {
    setFormError(null)
    try {
      const orgId = await createOrganization(values.name)
      setActiveOrgId(orgId)
      await refetch()
      void navigate('/', { replace: true })
    } catch (err) {
      setFormError(friendlyError(err, 'Não foi possível criar a empresa.'))
    }
  }

  return (
    <AuthCard title="Crie sua empresa">
      <p className="mb-4 text-sm text-muted">
        Você ainda não faz parte de nenhuma empresa no Tera. Dê um nome para começar — você será
        o(a) owner e pode convidar colaboradores depois.
      </p>
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} noValidate>
        <TextField
          label="Nome da empresa"
          autoComplete="organization"
          error={errors.name?.message}
          {...register('name')}
        />
        {formError ? <p className="mb-3 text-sm text-bad">{formError}</p> : null}
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Criando…' : 'Criar empresa'}
        </Button>
      </form>
    </AuthCard>
  )
}
