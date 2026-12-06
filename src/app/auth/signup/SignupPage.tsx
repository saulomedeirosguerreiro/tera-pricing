import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { AuthCard } from '../../../components/AuthCard'
import { Button } from '../../../components/Button'
import { TextField } from '../../../components/TextField'
import { friendlyError } from '../../../lib/errors'
import { supabase } from '../../../lib/supabase/client'
import { signupSchema, type SignupInput } from '../../../lib/validation/auth'

export default function SignupPage() {
  const navigate = useNavigate()
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmSent, setConfirmSent] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput>({ resolver: zodResolver(signupSchema) })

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
      setConfirmSent(true)
    }
  }

  if (confirmSent) {
    return (
      <AuthCard title="Confirme seu e-mail">
        <p className="text-sm text-muted">
          Enviamos um link de confirmação para o e-mail informado. Abra-o para concluir o cadastro.
        </p>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Criar conta">
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} noValidate>
        <TextField
          label="E-mail"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Senha"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <TextField
          label="Confirmar senha"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        {formError ? <p className="mb-3 text-sm text-bad">{formError}</p> : null}
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Criando conta…' : 'Criar conta'}
        </Button>
      </form>
      <div className="mt-4 text-sm text-muted">
        Já tem conta?{' '}
        <Link to="/login" className="hover:text-ink">
          Entrar
        </Link>
      </div>
    </AuthCard>
  )
}
