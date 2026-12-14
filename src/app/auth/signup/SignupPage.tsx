import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button } from '../../../components/Button'
import { peekInvitation } from '../../../lib/api/members'
import { friendlyError } from '../../../lib/errors'
import { supabase } from '../../../lib/supabase/client'
import { signupSchema, type SignupInput } from '../../../lib/validation/auth'
import { AuthField } from '../components/AuthField'
import { AuthLayout } from '../components/AuthLayout'
import { FormError, FormHeading } from '../components/FormHeading'
import { PasswordField } from '../components/PasswordField'
import { Stepper } from '../components/Stepper'
import { StrengthMeter } from '../components/StrengthMeter'
import { track } from '../../../lib/analytics/ga'

const linkClass =
  'font-semibold text-link hover:text-link-hover focus-visible:outline-2 focus-visible:outline-mint-dark'

export default function SignupPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const inviteToken = params.get('invite')
  const loginTo = inviteToken ? `/login?invite=${inviteToken}` : '/login'
  const invitePreview = useQuery({
    queryKey: ['invite', inviteToken],
    queryFn: () => peekInvitation(inviteToken!),
    enabled: !!inviteToken,
    retry: false,
  })
  // Only a still-valid invite changes the screen; a dead one falls back to the normal signup.
  const invite = invitePreview.data?.status === 'valid' ? invitePreview.data : null
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
    setValue,
  } = useForm<SignupInput>({ resolver: zodResolver(signupSchema) })
  const [accountExists, setAccountExists] = useState(false)
  const invitedEmail = invite?.email
  useEffect(() => {
    if (invitedEmail) setValue('email', invitedEmail)
  }, [invitedEmail, setValue])
  const password = useWatch({ control, name: 'password' }) ?? ''
  const typedEmail = useWatch({ control, name: 'email' })?.trim() ?? ''

  async function onSubmit(values: SignupInput) {
    setFormError(null)
    setAccountExists(false)
    const { data, error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
    })
    if (error) {
      setFormError(friendlyError(error, 'Não foi possível criar a conta. Tente de novo.'))
      setAccountExists(/user already registered/i.test(error.message))
      return
    }
    // Sem confirmação de e-mail, o signUp já devolve sessão. Se o projeto ainda estiver com a
    // confirmação ligada, não vem sessão: tentamos entrar na hora para não deixar a pessoa parada.
    if (!data.session) {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      })
      if (signInError) {
        setFormError(friendlyError(signInError, 'Conta criada. Entre com seu e-mail e senha.'))
        return
      }
    }
    track('sign_up', { method: 'email', via_invite: Boolean(invite) })
    void navigate(invite ? `/invite/${inviteToken}` : '/', { replace: true })
  }

  return (
    <AuthLayout
      maxWidth="md"
      heroTitle={
        invite ? 'Sua equipe já está esperando.' : 'Comece a precificar em poucos minutos.'
      }
      heroSubtitle={
        invite
          ? 'Crie sua conta para acessar os produtos, clientes e orçamentos da empresa.'
          : 'Crie sua conta, cadastre a empresa e configure os custos da sua operação. A tera calcula o resto.'
      }
      back={{ to: loginTo, label: 'Voltar para o login' }}
      above={invite ? undefined : <Stepper current={0} />}
      topAside={
        <>
          Já tem conta?{' '}
          <Link to={loginTo} className={linkClass}>
            Entrar
          </Link>
        </>
      }
    >
      <form
        onSubmit={(e) => void handleSubmit(onSubmit)(e)}
        noValidate
        className="flex flex-1 flex-col gap-4"
      >
        {invite ? (
          <FormHeading
            title={`Criar conta para entrar na ${invite.orgName}`}
            description="Use o e-mail do convite. Depois de criar a conta, você entra direto na empresa."
          />
        ) : (
          <FormHeading
            title="Criar conta"
            description="Você será o proprietário da empresa e poderá convidar a equipe depois."
          />
        )}
        <AuthField
          label="E-mail"
          icon="mail"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          placeholder="voce@empresa.com.br"
          readOnly={!!invite}
          hint={invite ? 'O convite vale só para este e-mail.' : undefined}
          error={errors.email?.message}
          {...register('email')}
        />
        <PasswordField
          label="Senha"
          autoComplete="new-password"
          enterKeyHint="next"
          placeholder="Mínimo de 6 caracteres"
          error={errors.password?.message}
          {...register('password')}
        />
        <StrengthMeter password={password} />
        <PasswordField
          label="Confirmar senha"
          autoComplete="new-password"
          enterKeyHint="done"
          placeholder="Repita a senha"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <FormError message={formError} />
        {accountExists ? (
          <div className="-mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px]">
            <Link to={loginTo} className={linkClass}>
              Entrar com esse e-mail
            </Link>
            <Link
              to="/reset-password"
              state={typedEmail ? { email: typedEmail } : undefined}
              className={linkClass}
            >
              Recuperar acesso
            </Link>
          </div>
        ) : null}
        <Button type="submit" size="lg" disabled={isSubmitting} className="mt-auto w-full lg:mt-0">
          {isSubmitting ? 'Criando conta…' : 'Criar conta'}
        </Button>
        <p className="text-center text-[13px] text-muted">
          Ao criar a conta você aceita os{' '}
          <Link to="/termos" className={linkClass}>
            Termos de uso
          </Link>{' '}
          e a{' '}
          <Link to="/privacidade" className={linkClass}>
            Política de Privacidade
          </Link>
          .
        </p>
        <p className="text-center text-[15px] text-muted lg:hidden">
          Já tem conta?{' '}
          <Link to={loginTo} className={`${linkClass} inline-flex min-h-11 items-center px-1`}>
            Entrar
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}
