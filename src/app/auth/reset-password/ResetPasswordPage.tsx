import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation } from 'react-router'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { friendlyError } from '../../../lib/errors'
import { supabase } from '../../../lib/supabase/client'
import { resetRequestSchema, type ResetRequestInput } from '../../../lib/validation/auth'
import { AuthField } from '../components/AuthField'
import { AuthLayout } from '../components/AuthLayout'
import { FormError, FormHeading, StatusBadgeIcon } from '../components/FormHeading'
import { clock, useCountdown } from '../components/useCountdown'

const RESEND_SECONDS = 60
const SEND_ERROR = 'Não foi possível enviar o link. Tente de novo.'

async function requestResetLink(email: string): Promise<string | null> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/auth/update-password`,
  })
  return error ? friendlyError(error, SEND_ERROR) : null
}

export default function ResetPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [resending, setResending] = useState(false)
  const { remaining, start } = useCountdown()
  const location = useLocation()
  const prefill = (location.state as { email?: unknown } | null)?.email
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetRequestInput>({
    resolver: zodResolver(resetRequestSchema),
    defaultValues: { email: typeof prefill === 'string' ? prefill : '' },
  })

  async function onSubmit(values: ResetRequestInput) {
    setFormError(null)
    const message = await requestResetLink(values.email)
    if (message) {
      setFormError(message)
      return
    }
    setSentTo(values.email)
    start(RESEND_SECONDS)
  }

  async function resend() {
    if (!sentTo) return
    setFormError(null)
    setResending(true)
    const message = await requestResetLink(sentTo)
    setResending(false)
    if (message) setFormError(message)
    else start(RESEND_SECONDS)
  }

  return (
    <AuthLayout
      heroTitle="Acontece com todo mundo."
      heroSubtitle="Enviamos um link seguro para o seu e-mail. Seus produtos, clientes e orçamentos continuam exatamente onde estavam."
      back={{ to: '/login', label: 'Voltar para o login' }}
      footer="Precisa de ajuda? Fale com o administrador da sua empresa."
    >
      {sentTo ? (
        <div className="flex flex-1 flex-col items-center gap-[18px] text-center short:lg:gap-3.5">
          <StatusBadgeIcon>
            <Icon name="mail" size={28} />
          </StatusBadgeIcon>
          <FormHeading
            center
            title="Verifique seu e-mail"
            description={
              <>
                Se <strong className="text-ink">{sentTo}</strong> estiver cadastrado, enviamos um
                link para redefinir a senha.
              </>
            }
          />
          <FormError message={formError} />
          <p className="text-[13px] text-muted">Não chegou? Confira o spam ou reenvie o link.</p>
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
                ? `Reenviar em ${clock(remaining)}`
                : 'Reenviar link'}
          </Button>
          <Link
            to="/login"
            className="mt-auto flex min-h-11 items-center text-[15px] font-semibold text-link hover:text-link-hover lg:mt-0"
          >
            Voltar para o login
          </Link>
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleSubmit(onSubmit)(e)}
          noValidate
          className="flex flex-1 flex-col gap-4 lg:flex-none lg:gap-[18px] short:lg:gap-3.5"
        >
          <span className="hidden size-[52px] items-center justify-center rounded-[14px] bg-mint-soft text-link lg:flex">
            <Icon name="key" size={24} />
          </span>
          <FormHeading
            title="Recuperar senha"
            description="Informe o e-mail da sua conta e enviaremos um link para criar uma nova senha."
          />
          <AuthField
            label="E-mail"
            icon="mail"
            type="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="send"
            placeholder="voce@empresa.com.br"
            error={errors.email?.message}
            {...register('email')}
          />
          <FormError message={formError} />
          <Button
            type="submit"
            size="lg"
            disabled={isSubmitting}
            className="mt-auto w-full lg:mt-0"
          >
            {isSubmitting ? 'Enviando…' : 'Enviar link de recuperação'}
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
