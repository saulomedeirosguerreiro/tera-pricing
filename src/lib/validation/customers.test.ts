import { describe, expect, it } from 'vitest'
import { customerSchema } from './customers'

describe('customerSchema', () => {
  it('aceita nome sozinho, com contato nulo', () => {
    expect(customerSchema.safeParse({ name: 'Ateliê Nimbus', contact: null }).success).toBe(true)
  })
  it('rejeita nome vazio', () => {
    expect(customerSchema.safeParse({ name: '', contact: null }).success).toBe(false)
  })
})
