import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { AuthCard } from '../../../components/AuthCard'
import { Button } from '../../../components/Button'
import { TextField } from '../../../components/TextField'
import { friendlyError } from '../../../lib/errors'
import { supabase } from '../../../lib/supabase/client'
import { resetRequestSchema, type ResetRequestInput } from '../../../lib/validation/auth'

export default function ResetPasswordPage() {
  const [sent, setSent] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetRequestInput>({ resolver: zodResolver(resetRequestSchema) })

  async function onSubmit(values: ResetRequestInput) {
    setFormError(null)
    const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
      redirectTo: `${window.location.origin}/auth/update-password`,
    })
    if (error) {
      setFormError(friendlyError(error, 'Não foi possível enviar o link. Tente de novo.'))
      return
    }
    setSent(true)
  }

  if (sent) {
    return (
      <AuthCard title="Verifique seu e-mail">
        <p className="text-sm text-muted">
          Se esse e-mail estiver cadastrado, enviamos um link para redefinir a senha.
        </p>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Recuperar senha">
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} noValidate>
        <TextField
          label="E-mail"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        {formError ? <p className="mb-3 text-sm text-bad">{formError}</p> : null}
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Enviando…' : 'Enviar link de recuperação'}
        </Button>
      </form>
      <div className="mt-4 text-sm text-muted">
        <Link to="/login" className="hover:text-ink">
          Voltar para o login
        </Link>
      </div>
    </AuthCard>
  )
}
