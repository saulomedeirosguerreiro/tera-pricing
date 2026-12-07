import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { friendlyError } from '../../../lib/errors'
import { supabase } from '../../../lib/supabase/client'
import { updatePasswordSchema, type UpdatePasswordInput } from '../../../lib/validation/auth'
import { AuthLayout } from '../components/AuthLayout'
import { FormError, FormHeading, StatusBadgeIcon } from '../components/FormHeading'
import { PasswordField } from '../components/PasswordField'
import { StrengthMeter } from '../components/StrengthMeter'

/**
 * Landed on from the password-recovery email link (supabase-js reads the recovery token out of
 * the URL itself and sets a session before this component mounts — no guard needed here beyond
 * the update call itself failing if there is no valid recovery session).
 */
export default function UpdatePasswordPage() {
  const navigate = useNavigate()
  const [formError, setFormError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<UpdatePasswordInput>({ resolver: zodResolver(updatePasswordSchema) })

  const password = useWatch({ control, name: 'password' }) ?? ''

  async function onSubmit(values: UpdatePasswordInput) {
    setFormError(null)
    const { error } = await supabase.auth.updateUser({ password: values.password })
    if (error) {
      setFormError(friendlyError(error, 'Não foi possível salvar a nova senha. Tente de novo.'))
      return
    }
    setDone(true)
  }

  return (
    <AuthLayout
      heroTitle="Acontece com todo mundo."
      heroSubtitle="Defina uma senha nova e volte a precificar. Seus produtos, clientes e orçamentos continuam exatamente onde estavam."
      back={done ? undefined : { to: '/login', label: 'Voltar para o login' }}
      footer="Precisa de ajuda? Fale com o administrador da sua empresa."
    >
      {done ? (
        <div className="flex flex-1 flex-col items-center gap-[18px] text-center short:lg:gap-3.5">
          <StatusBadgeIcon solid>
            <Icon name="check" size={30} strokeWidth={2.4} />
          </StatusBadgeIcon>
          <FormHeading
            center
            title="Senha atualizada"
            description="Pronto! Use a nova senha no próximo acesso."
          />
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
          className="flex flex-1 flex-col gap-4 lg:flex-none lg:gap-[18px] short:lg:gap-3.5"
        >
          <FormHeading title="Defina a nova senha" description="Use pelo menos 6 caracteres." />
          <PasswordField
            label="Nova senha"
            autoComplete="new-password"
            enterKeyHint="next"
            error={errors.password?.message}
            {...register('password')}
          />
          <StrengthMeter password={password} />
          <PasswordField
            label="Confirmar senha"
            autoComplete="new-password"
            enterKeyHint="done"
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
            {isSubmitting ? 'Salvando…' : 'Salvar nova senha'}
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
