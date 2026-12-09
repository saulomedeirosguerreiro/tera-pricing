import { describe, expect, it } from 'vitest'
import {
  accountSchema,
  fieldErrors,
  planRowsSchema,
  settlementSchema,
  transferSchema,
} from './finance'

describe('accountSchema', () => {
  it('lê o saldo inicial digitado e aceita vazio como zero', () => {
    const base = {
      name: ' Banco ',
      kind: 'checking',
      color: '#6366f1',
      description: '',
      is_default: false,
    }
    expect(accountSchema.parse({ ...base, opening_balance: '1.234,50' })).toMatchObject({
      name: 'Banco',
      opening_balance: 1234.5,
      description: null,
    })
    expect(accountSchema.parse({ ...base, opening_balance: '' }).opening_balance).toBe(0)
  })
})

describe('settlementSchema', () => {
  const values = {
    amount: '300',
    occurred_on: '2026-12-10',
    account_id: 'a',
    payment_method: 'pix',
  }
  it('aceita baixa parcial até o valor em aberto', () => {
    expect(settlementSchema(840).parse(values).amount).toBe(300)
    expect(settlementSchema(840).safeParse({ ...values, amount: '840,01' }).success).toBe(false)
  })
  it('exige a conta', () => {
    const result = settlementSchema(840).safeParse({ ...values, account_id: '' })
    expect(result.success).toBe(false)
    if (!result.success) expect(fieldErrors(result.error).account_id).toBe('Escolha a conta.')
  })
})

describe('transferSchema', () => {
  it('não aceita a mesma conta dos dois lados', () => {
    const result = transferSchema.safeParse({
      from_account_id: 'a',
      to_account_id: 'a',
      amount: '10',
      occurred_on: '2026-12-10',
      note: '',
    })
    expect(result.success).toBe(false)
  })
})

describe('planRowsSchema', () => {
  const row = {
    amount: '840',
    due_date: '2026-12-16',
    account_id: '',
    payment_method: '',
    paid: false,
  }
  it('parcela já recebida precisa de conta', () => {
    expect(planRowsSchema.safeParse([row]).success).toBe(true)
    const result = planRowsSchema.safeParse([row, { ...row, paid: true }])
    expect(result.success).toBe(false)
    if (!result.success) expect(fieldErrors(result.error)['1.account_id']).toContain('conta')
  })
  it('exige ao menos uma parcela', () => {
    expect(planRowsSchema.safeParse([]).success).toBe(false)
  })
})
