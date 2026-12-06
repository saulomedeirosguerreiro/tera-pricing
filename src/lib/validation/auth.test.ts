import { describe, expect, it } from 'vitest'
import {
  loginSchema,
  onboardingSchema,
  resetRequestSchema,
  signupSchema,
  updatePasswordSchema,
} from './auth'

describe('loginSchema', () => {
  it('aceita e-mail e senha válidos', () => {
    expect(loginSchema.safeParse({ email: 'a@b.com', password: 'x' }).success).toBe(true)
  })
  it('rejeita e-mail inválido', () => {
    expect(loginSchema.safeParse({ email: 'não-é-email', password: 'x' }).success).toBe(false)
  })
})

describe('signupSchema', () => {
  it('rejeita senha curta', () => {
    const result = signupSchema.safeParse({
      email: 'a@b.com',
      password: '123',
      confirmPassword: '123',
    })
    expect(result.success).toBe(false)
  })
  it('rejeita quando as senhas não coincidem', () => {
    const result = signupSchema.safeParse({
      email: 'a@b.com',
      password: 'abcdef',
      confirmPassword: 'ghijkl',
    })
    expect(result.success).toBe(false)
  })
  it('aceita dados válidos', () => {
    const result = signupSchema.safeParse({
      email: 'a@b.com',
      password: 'abcdef',
      confirmPassword: 'abcdef',
    })
    expect(result.success).toBe(true)
  })
})

describe('resetRequestSchema e updatePasswordSchema', () => {
  it('reseta exige e-mail', () => {
    expect(resetRequestSchema.safeParse({ email: '' }).success).toBe(false)
  })
  it('updatePassword exige senhas iguais', () => {
    expect(
      updatePasswordSchema.safeParse({ password: 'abcdef', confirmPassword: 'abcdef' }).success,
    ).toBe(true)
  })
})

describe('onboardingSchema', () => {
  it('exige nome com pelo menos 2 caracteres', () => {
    expect(onboardingSchema.safeParse({ name: 'A' }).success).toBe(false)
    expect(onboardingSchema.safeParse({ name: 'Ateliê 3D' }).success).toBe(true)
  })
})
