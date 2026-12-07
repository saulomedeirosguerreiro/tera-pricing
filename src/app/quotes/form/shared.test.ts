import { describe, expect, it } from 'vitest'
import { asNullableNumber as productNullable } from '../../products/formShared'
import { asNullableNumber } from './shared'

describe.each([
  ['orçamento', asNullableNumber],
  ['produto', productNullable],
])('asNullableNumber (%s)', (_, fn) => {
  it('vazio e null (valor padrão do formulário) viram null, nunca 0', () => {
    expect(fn('')).toBeNull()
    expect(fn(null)).toBeNull()
  })
  it('converte números', () => {
    expect(fn('80')).toBe(80)
    expect(fn('0')).toBe(0)
  })
})
