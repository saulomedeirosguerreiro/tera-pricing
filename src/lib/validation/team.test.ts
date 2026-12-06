import { describe, expect, it } from 'vitest'
import { brandingSchema, inviteSchema } from './team'

describe('inviteSchema', () => {
  it('aceita papéis válidos', () => {
    expect(inviteSchema.safeParse({ email: 'a@b.com', role: 'operator' }).success).toBe(true)
  })
  it('rejeita papel inválido', () => {
    expect(inviteSchema.safeParse({ email: 'a@b.com', role: 'superadmin' }).success).toBe(false)
  })
})

describe('brandingSchema', () => {
  it('exige cores no formato #RRGGBB', () => {
    expect(
      brandingSchema.safeParse({ brand_primary_color: '#0A1633', brand_accent_color: '#2EE6B0' })
        .success,
    ).toBe(true)
    expect(
      brandingSchema.safeParse({ brand_primary_color: 'azul', brand_accent_color: '#2EE6B0' })
        .success,
    ).toBe(false)
  })
})
