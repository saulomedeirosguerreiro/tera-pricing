import { describe, expect, it } from 'vitest'
import { formatDocument, formatPhone, isValidCnpj, isValidCpf, isValidDocument } from './br'

describe('CPF/CNPJ', () => {
  it('valida CPF pelos dígitos verificadores', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true)
    expect(isValidCpf('52998224725')).toBe(true)
    expect(isValidCpf('529.982.247-26')).toBe(false)
    expect(isValidCpf('111.111.111-11')).toBe(false)
    expect(isValidCpf('123')).toBe(false)
  })

  it('valida CNPJ pelos dígitos verificadores', () => {
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true)
    expect(isValidCnpj('11222333000182')).toBe(false)
    expect(isValidCnpj('00.000.000/0000-00')).toBe(false)
  })

  it('isValidDocument escolhe pelo tamanho', () => {
    expect(isValidDocument('52998224725')).toBe(true)
    expect(isValidDocument('11222333000181')).toBe(true)
    expect(isValidDocument('1234567')).toBe(false)
  })

  it('formata', () => {
    expect(formatDocument('52998224725')).toBe('529.982.247-25')
    expect(formatDocument('11222333000181')).toBe('11.222.333/0001-81')
    expect(formatPhone('11988887777')).toBe('(11) 98888-7777')
    expect(formatPhone('1138887777')).toBe('(11) 3888-7777')
    expect(formatPhone('5511988887777')).toBe('+55 (11) 98888-7777')
  })
})
