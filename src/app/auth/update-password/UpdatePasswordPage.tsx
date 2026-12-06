import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { AuthCard } from '../../../components/AuthCard'
import { Button } from '../../../components/Button'
import { TextField } from '../../../components/TextField'
import { friendlyError } from '../../../lib/errors'
import { supabase } from '../../../lib/supabase/client'
import { updatePasswordSchema, type UpdatePasswordInput } from '../../../lib/validation/auth'

/**
 * Landed on from the password-recovery email link (supabase-js reads the recovery token out of
 * the URL itself and sets a session before this component mounts — no guard needed here beyond
 * the update call itself failing if there is no valid recovery session).
 */
export default function UpdatePasswordPage() {
  const navigate = useNavigate()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<UpdatePasswordInput>({ resolver: zodResolver(updatePasswordSchema) })

  async function onSubmit(values: UpdatePasswordInput) {
    setFormError(null)
    const { error } = await supabase.auth.updateUser({ password: values.password })
    if (error) {
      setFormError(friendlyError(error, 'Não foi possível salvar a nova senha. Tente de novo.'))
      return
    }
    void navigate('/', { replace: true })
  }

  return (
    <AuthCard title="Definir nova senha">
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} noValidate>
        <TextField
          label="Nova senha"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <TextField
          label="Confirmar nova senha"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        {formError ? <p className="mb-3 text-sm text-bad">{formError}</p> : null}
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Salvando…' : 'Salvar nova senha'}
        </Button>
      </form>
    </AuthCard>
  )
}
