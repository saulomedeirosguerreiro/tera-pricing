import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router'
import { AuthCard } from '../../../components/AuthCard'
import { Button } from '../../../components/Button'
import { TextField } from '../../../components/TextField'
import { supabase } from '../../../lib/supabase/client'
import { loginSchema, type LoginInput } from '../../../lib/validation/auth'

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) })

  async function onSubmit(values: LoginInput) {
    setFormError(null)
    const { error } = await supabase.auth.signInWithPassword(values)
    if (error) {
      setFormError('E-mail ou senha incorretos.')
      return
    }
    const redirectTo =
      (location.state as { from?: { pathname: string } } | null)?.from?.pathname ?? '/'
    void navigate(redirectTo, { replace: true })
  }

  return (
    <AuthCard title="Entrar">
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
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        {formError ? <p className="mb-3 text-sm text-bad">{formError}</p> : null}
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>
      <div className="mt-4 flex justify-between text-sm text-muted">
        <Link to="/signup" className="hover:text-ink">
          Criar conta
        </Link>
        <Link to="/reset-password" className="hover:text-ink">
          Esqueci minha senha
        </Link>
      </div>
    </AuthCard>
  )
}
