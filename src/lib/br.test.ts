import { describe, expect, it } from 'vitest'
import {
  formatDocument,
  formatPhone,
  isValidCnpj,
  isValidCpf,
  isValidDocument,
  maskDocument,
  maskPhone,
  normalizeDocument,
} from './br'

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

describe('CNPJ alfanumérico (IN RFB 2.229/2024)', () => {
  it('valida pelo exemplo oficial; letras minúsculas e pontuação são aceitas', () => {
    expect(isValidCnpj('12.ABC.345/01DE-35')).toBe(true)
    expect(isValidCnpj('12abc34501de35')).toBe(true)
    expect(isValidDocument('12.ABC.345/01DE-35')).toBe(true)
    expect(isValidCnpj('12.ABC.345/01DE-36')).toBe(false)
    expect(isValidCnpj('12.ABC.345/01DE-3X')).toBe(false)
    expect(isValidCnpj('AAAAAAAAAAAAAA')).toBe(false)
  })

  it('CNPJ numérico e CPF continuam valendo', () => {
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true)
    expect(isValidDocument('529.982.247-25')).toBe(true)
  })

  it('normaliza e formata', () => {
    expect(normalizeDocument('12.abc.345/01de-35')).toBe('12ABC34501DE35')
    expect(formatDocument('12ABC34501DE35')).toBe('12.ABC.345/01DE-35')
  })
})

describe('máscaras enquanto digita', () => {
  it('telefone', () => {
    const steps = ['1', '11', '119', '11988', '1198888', '1138887777', '11988887777']
    expect(steps.map(maskPhone)).toEqual([
      '(1',
      '(11',
      '(11) 9',
      '(11) 988',
      '(11) 9888-8',
      '(11) 3888-7777',
      '(11) 98888-7777',
    ])
    expect(maskPhone('5511988887777')).toBe('+55 (11) 98888-7777')
    expect(maskPhone('(11) 98888-77771234')).toBe('(11) 98888-7777') // dígitos a mais são cortados
    expect(maskPhone('')).toBe('')
  })

  it('CPF e CNPJ (numérico e com letras)', () => {
    expect(maskDocument('529982')).toBe('529.982')
    expect(maskDocument('52998224725')).toBe('529.982.247-25')
    expect(maskDocument('112223330001')).toBe('11.222.333/0001')
    expect(maskDocument('11222333000181')).toBe('11.222.333/0001-81')
    expect(maskDocument('12abc')).toBe('12.ABC')
    expect(maskDocument('12abc34501de35')).toBe('12.ABC.345/01DE-35')
    expect(maskDocument('12ABC34501DEXX')).toBe('12.ABC.345/01DE')
    expect(maskDocument('12ABC34501DE3599')).toBe('12.ABC.345/01DE-35')
  })
})
