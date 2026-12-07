import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { friendlyError } from '../../../lib/errors'
import { supabase } from '../../../lib/supabase/client'
import { signupSchema, type SignupInput } from '../../../lib/validation/auth'
import { AuthField } from '../components/AuthField'
import { AuthLayout } from '../components/AuthLayout'
import { FormError, FormHeading, StatusBadgeIcon } from '../components/FormHeading'
import { PasswordField } from '../components/PasswordField'
import { Stepper } from '../components/Stepper'
import { StrengthMeter } from '../components/StrengthMeter'
import { clock, useCountdown } from '../components/useCountdown'

const RESEND_SECONDS = 60
const linkClass =
  'font-semibold text-link hover:text-link-hover focus-visible:outline-2 focus-visible:outline-mint-dark'

export default function SignupPage() {
  const navigate = useNavigate()
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null)
  const [resending, setResending] = useState(false)
  const { remaining, start } = useCountdown()
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput>({ resolver: zodResolver(signupSchema) })
  const password = useWatch({ control, name: 'password' }) ?? ''

  async function onSubmit(values: SignupInput) {
    setFormError(null)
    const { data, error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
    })
    if (error) {
      setFormError(friendlyError(error, 'Não foi possível criar a conta. Tente de novo.'))
      return
    }
    // Local dev has auth.email.enable_confirmations = false, so signUp already returns a usable
    // session; a production project with confirmations on returns no session until the user
    // clicks the confirmation link, so we handle both cases here.
    if (data.session) {
      void navigate('/', { replace: true })
    } else {
      setConfirmEmail(values.email)
      start(RESEND_SECONDS)
    }
  }

  async function resend() {
    if (!confirmEmail) return
    setFormError(null)
    setResending(true)
    const { error } = await supabase.auth.resend({ type: 'signup', email: confirmEmail })
    setResending(false)
    if (error) setFormError(friendlyError(error, 'Não foi possível reenviar o e-mail.'))
    else start(RESEND_SECONDS)
  }

  return (
    <AuthLayout
      maxWidth="md"
      heroTitle="Comece a precificar em poucos minutos."
      heroSubtitle="Crie sua conta, cadastre a empresa e configure os custos da sua operação. A tera calcula o resto."
      back={{ to: '/login', label: 'Voltar para o login' }}
      above={<Stepper current={confirmEmail ? 1 : 0} />}
      topAside={
        <>
          Já tem conta?{' '}
          <Link to="/login" className={linkClass}>
            Entrar
          </Link>
        </>
      }
    >
      {confirmEmail ? (
        <div className="flex flex-1 flex-col items-center gap-[18px] text-center short:lg:gap-3.5">
          <StatusBadgeIcon>
            <Icon name="mail" size={28} />
          </StatusBadgeIcon>
          <FormHeading
            center
            title="Confirme seu e-mail"
            description={
              <>
                Enviamos um link de confirmação para{' '}
                <strong className="text-ink">{confirmEmail}</strong>. Abra-o para concluir o
                cadastro.
              </>
            }
          />
          <FormError message={formError} />
          <Button
            variant="secondary"
            size="lg"
            className="w-full"
            disabled={remaining > 0 || resending}
            onClick={() => void resend()}
          >
            {resending
              ? 'Reenviando…'
              : remaining > 0
                ? `Reenviar e-mail em ${clock(remaining)}`
                : 'Reenviar e-mail'}
          </Button>
          <Link
            to="/login"
            className="mt-auto flex min-h-11 items-center text-[15px] font-semibold text-link hover:text-link-hover lg:mt-0"
          >
            Já confirmei, entrar
          </Link>
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleSubmit(onSubmit)(e)}
          noValidate
          className="flex flex-1 flex-col gap-4"
        >
          <FormHeading
            title="Criar conta"
            description="Você será o proprietário da empresa e poderá convidar a equipe depois."
          />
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
          <Button
            type="submit"
            size="lg"
            disabled={isSubmitting}
            className="mt-auto w-full lg:mt-0"
          >
            {isSubmitting ? 'Criando conta…' : 'Criar conta'}
          </Button>
          <p className="text-center text-[15px] text-muted lg:hidden">
            Já tem conta?{' '}
            <Link to="/login" className={`${linkClass} inline-flex min-h-11 items-center px-1`}>
              Entrar
            </Link>
          </p>
        </form>
      )}
    </AuthLayout>
  )
}
