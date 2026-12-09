import { describe, expect, it } from 'vitest'
import { decimalText, parseMoneyInput } from './format'

describe('parseMoneyInput', () => {
  it.each([
    ['25', 25],
    ['25,5', 25.5],
    ['1.234,50', 1234.5],
    ['R$ 12,90', 12.9],
    ['12.9', 12.9],
  ])('%s -> %s', (text, value) => expect(parseMoneyInput(text)).toBe(value))
  it('vazio é NaN', () => expect(parseMoneyInput('  ')).toBeNaN())
})

describe('decimalText', () => {
  it.each([
    [3.8, '3,80'],
    [1234.5, '1.234,50'],
    [0, '0,00'],
  ])('%s -> %s', (value, text) => expect(decimalText(value)).toBe(text))

  it('null e NaN viram string vazia', () => {
    expect(decimalText(null)).toBe('')
    expect(decimalText(undefined)).toBe('')
    expect(decimalText(NaN)).toBe('')
  })

  it('respeita o número de casas', () => expect(decimalText(2.5, 0)).toBe('3'))

  it('faz round-trip com parseMoneyInput', () =>
    expect(parseMoneyInput(decimalText(1234.56))).toBe(1234.56))
})
