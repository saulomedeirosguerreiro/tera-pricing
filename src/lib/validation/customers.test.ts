import { describe, expect, it } from 'vitest'
import { customerSchema } from './customers'

describe('customerSchema', () => {
  it('aceita nome sozinho, com contato nulo', () => {
    expect(
      customerSchema.safeParse({ name: 'Ateliê Nimbus', contact: null, show_name_with_logo: true })
        .success,
    ).toBe(true)
  })
  it('exige a opção de mostrar o nome ao lado da logo', () => {
    expect(customerSchema.safeParse({ name: 'VICTA', contact: null }).success).toBe(false)
  })
  it('rejeita nome vazio', () => {
    expect(
      customerSchema.safeParse({ name: '', contact: null, show_name_with_logo: true }).success,
    ).toBe(false)
  })
})
