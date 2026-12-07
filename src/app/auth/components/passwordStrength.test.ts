import { describe, expect, it } from 'vitest'
import { passwordStrength } from './passwordStrength'

describe('passwordStrength', () => {
  it('vazia não pontua', () => {
    expect(passwordStrength('')).toEqual({ score: 0, label: '' })
  })
  it('curta é fraca', () => {
    expect(passwordStrength('abc').score).toBe(0)
    expect(passwordStrength('abcdef')).toEqual({ score: 1, label: 'fraca' })
  })
  it('8 caracteres simples é razoável', () => {
    expect(passwordStrength('abcdefgh').score).toBe(2)
  })
  it('variedade sobe a nota', () => {
    expect(passwordStrength('Abcdef12').score).toBe(3)
    expect(passwordStrength('Abcdefgh1234!').score).toBe(4)
  })
})
