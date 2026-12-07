import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useNavigate } from 'react-router'
import { Button } from '../../components/Button'
import { Icon } from '../../components/icons'
import { LoadingScreen } from '../../components/LoadingScreen'
import { ImageDropzone } from '../../components/ui/ImageDropzone'
import { createOrganization, updateBranding, uploadLogo } from '../../lib/api/organizations'
import { friendlyError } from '../../lib/errors'
import { useOrg } from '../../lib/org/OrgProvider'
import { onboardingSchema, type OnboardingInput } from '../../lib/validation/auth'
import { AuthField } from '../auth/components/AuthField'
import { AuthLayout } from '../auth/components/AuthLayout'
import { FormError, FormHeading, StatusBadgeIcon } from '../auth/components/FormHeading'
import { Stepper } from '../auth/components/Stepper'

const NEXT_STEPS = [
  {
    to: '/settings?tab=profiles',
    title: 'Configurar modelo de operação',
    hint: 'Custos de máquina, energia e mão de obra',
  },
  { to: '/products/new', title: 'Cadastrar o primeiro produto', hint: 'Peça, filamento e tempo' },
  { to: '/customers', title: 'Adicionar um cliente', hint: 'Para quem você vai orçar' },
] as const

export default function OnboardingPage() {
  const navigate = useNavigate()
  const { memberships, loading, setActiveOrgId, refetch } = useOrg()
  const [formError, setFormError] = useState<string | null>(null)
  const [logo, setLogo] = useState<File | null>(null)
  const [logoWarning, setLogoWarning] = useState<string | null>(null)
  const [created, setCreated] = useState(false)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingInput>({ resolver: zodResolver(onboardingSchema) })

  useEffect(() => {
    if (!logoPreview) return
    return () => URL.revokeObjectURL(logoPreview)
  }, [logoPreview])

  if (loading) return <LoadingScreen />
  // Someone who already belongs to an org has nothing to do here (except the "Pronto" step).
  if (memberships.length > 0 && !created) return <Navigate to="/" replace />

  function pickLogo(file: File) {
    setLogo(file)
    setLogoPreview(URL.createObjectURL(file))
  }

  async function attachLogo(orgId: string, file: File) {
    try {
      const path = await uploadLogo(orgId, file)
      await updateBranding(orgId, { logo_path: path })
    } catch {
      setLogoWarning(
        'A empresa foi criada, mas não conseguimos enviar o logo. Envie-o depois em Configurações.',
      )
    }
  }

  async function onSubmit(values: OnboardingInput) {
    setFormError(null)
    try {
      const orgId = await createOrganization(values.name)
      if (logo) await attachLogo(orgId, logo)
      setActiveOrgId(orgId)
      await refetch()
      setCreated(true)
    } catch (err) {
      setFormError(friendlyError(err, 'Não foi possível criar a empresa.'))
    }
  }

  return (
    <AuthLayout
      maxWidth="md"
      heroTitle="Comece a precificar em poucos minutos."
      heroSubtitle="Crie sua conta, cadastre a empresa e configure os custos da sua operação. A tera calcula o resto."
      above={<Stepper current={created ? 3 : 2} />}
    >
      {created ? (
        <div className="flex flex-1 flex-col gap-4 lg:gap-[18px] short:lg:gap-3.5">
          <StatusBadgeIcon solid>
            <Icon name="check" size={26} strokeWidth={2.4} />
          </StatusBadgeIcon>
          <FormHeading
            title="Tudo pronto!"
            description="Três passos para o seu primeiro orçamento:"
          />
          {logoWarning ? (
            <p role="status" className="text-[13px] text-warn-dark">
              {logoWarning}
            </p>
          ) : null}
          <ol className="flex flex-col gap-2">
            {NEXT_STEPS.map((step, i) => (
              <li key={step.to}>
                <Link
                  to={step.to}
                  replace
                  className="flex min-h-14 items-center gap-3 rounded-2xl border border-line-soft px-4 py-2 text-ink transition hover:border-dash hover:bg-subtle focus-visible:outline-2 focus-visible:outline-mint-dark lg:rounded-xl lg:py-3"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ink text-[13px] font-bold text-white">
                    {i + 1}
                  </span>
                  <span className="flex-1 text-[15px] lg:text-sm">
                    <strong className="block font-semibold">{step.title}</strong>
                    <span className="hidden text-xs text-muted lg:block">{step.hint}</span>
                  </span>
                  <Icon name="chevronRight" size={16} strokeWidth={2} className="text-[#7b869b]" />
                </Link>
              </li>
            ))}
          </ol>
          <Button
            size="lg"
            className="mt-auto w-full lg:mt-0"
            onClick={() => void navigate('/', { replace: true })}
          >
            Ir para o painel
          </Button>
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleSubmit(onSubmit)(e)}
          noValidate
          className="flex flex-1 flex-col gap-4"
        >
          <FormHeading
            title="Crie sua empresa"
            description="É o espaço onde ficam produtos, clientes e orçamentos."
          />
          <AuthField
            label="Nome da empresa"
            icon="building"
            autoComplete="organization"
            enterKeyHint="done"
            placeholder="Ex.: Tera 3D Studio"
            error={errors.name?.message}
            {...register('name')}
          />
          <ImageDropzone
            label="Logo da empresa"
            hint={
              logo ? 'Será enviado ao criar a empresa' : 'Opcional · aparece nos orçamentos em PDF'
            }
            fileName={logo?.name}
            previewUrl={logoPreview}
            maxSizeMb={2}
            onFile={pickLogo}
          />
          <FormError message={formError} />
          <Button
            type="submit"
            size="lg"
            disabled={isSubmitting}
            className="mt-auto w-full lg:mt-0"
          >
            {isSubmitting ? 'Criando…' : 'Criar empresa'}
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
