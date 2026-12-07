import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { peekInvitation } from '../../../lib/api/members'
import { supabase } from '../../../lib/supabase/client'
import { loginSchema, type LoginInput } from '../../../lib/validation/auth'
import { AuthField } from '../components/AuthField'
import { AuthLayout } from '../components/AuthLayout'
import { FormError, FormHeading } from '../components/FormHeading'
import { PasswordField } from '../components/PasswordField'

const linkClass =
  'font-semibold text-link hover:text-link-hover focus-visible:outline-2 focus-visible:outline-mint-dark'

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const invite = params.get('invite')
  const signupTo = invite ? `/signup?invite=${invite}` : '/signup'
  const invitePreview = useQuery({
    queryKey: ['invite', invite],
    queryFn: () => peekInvitation(invite!),
    enabled: !!invite,
    retry: false,
  })
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
    setValue,
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) })
  const invitedEmail = invitePreview.data?.email
  useEffect(() => {
    if (invitedEmail) setValue('email', invitedEmail)
  }, [invitedEmail, setValue])
  const typedEmail = useWatch({ control, name: 'email' })?.trim() ?? ''

  async function onSubmit(values: LoginInput) {
    setFormError(null)
    const { error } = await supabase.auth.signInWithPassword(values)
    if (error) {
      setFormError('E-mail ou senha incorretos.')
      return
    }
    const redirectTo = invite
      ? `/invite/${invite}`
      : ((location.state as { from?: { pathname: string } } | null)?.from?.pathname ?? '/')
    void navigate(redirectTo, { replace: true })
  }

  return (
    <AuthLayout
      tallMobileHero
      heroTitle="Preço certo para cada peça impressa."
      heroSubtitle="Filamento, energia, desgaste da máquina, trocas de cor e impostos no mesmo cálculo — com tabela B2B pronta para enviar."
      topAside={
        <>
          Novo por aqui?{' '}
          <Link to={signupTo} className={linkClass}>
            Criar conta grátis
          </Link>
        </>
      }
      footer={`© ${new Date().getFullYear()} tera`}
    >
      <form
        onSubmit={(e) => void handleSubmit(onSubmit)(e)}
        noValidate
        className="flex flex-1 flex-col gap-4 lg:flex-none lg:gap-[18px] short:lg:gap-3.5"
      >
        {invitePreview.data?.status === 'valid' ? (
          <FormHeading
            eyebrow="Convite"
            title="Entrar para aceitar o convite"
            description={`Entre com ${invitePreview.data.email} para fazer parte da ${invitePreview.data.orgName}.`}
          />
        ) : (
          <FormHeading
            eyebrow="Bem-vindo de volta"
            title="Entrar na tera"
            description="Continue de onde parou nos seus orçamentos."
          />
        )}
        <AuthField
          label="E-mail"
          icon="mail"
          type="email"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          placeholder="voce@empresa.com.br"
          error={errors.email?.message}
          {...register('email')}
        />
        <PasswordField
          label="Senha"
          autoComplete="current-password"
          enterKeyHint="go"
          error={errors.password?.message}
          aside={
            <Link
              to="/reset-password"
              state={typedEmail ? { email: typedEmail } : undefined}
              className={`${linkClass} -my-3 flex min-h-11 items-center text-[15px] lg:my-0 lg:min-h-0 lg:text-[13px]`}
            >
              Esqueci a senha
            </Link>
          }
          {...register('password')}
        />
        <FormError message={formError} />
        <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Entrando…' : 'Entrar'}
          {isSubmitting ? null : <Icon name="arrowRight" size={18} strokeWidth={2} />}
        </Button>
        <p className="flex items-center gap-2 text-xs text-muted">
          <Icon name="shield" size={14} strokeWidth={2} className="shrink-0" />
          Seus custos e margens ficam visíveis só para a sua equipe.
        </p>
        <p className="mt-auto flex items-center justify-center gap-1 text-[15px] text-muted lg:hidden">
          Novo por aqui?{' '}
          <Link to={signupTo} className={`${linkClass} inline-flex min-h-11 items-center px-1`}>
            Criar conta
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}
