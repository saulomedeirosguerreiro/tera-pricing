import { describe, expect, it } from 'vitest'
import { parsePieceTime } from './pieceTime'

describe('parsePieceTime', () => {
  it('número puro é hora, com vírgula ou ponto', () => {
    expect(parsePieceTime('2')).toBe(120)
    expect(parsePieceTime('2,5')).toBe(150)
    expect(parsePieceTime('0.25')).toBe(15)
  })

  it('aceita horas e minutos com unidade', () => {
    expect(parsePieceTime('2h30m')).toBe(150)
    expect(parsePieceTime('2h')).toBe(120)
    expect(parsePieceTime('45m')).toBe(45)
    expect(parsePieceTime('90 min')).toBe(90)
    expect(parsePieceTime('1h 20m 30s')).toBe(80.5)
    expect(parsePieceTime('1,5h')).toBe(90)
    expect(parsePieceTime('2H30M')).toBe(150)
  })

  it('minutos sem a letra depois das horas', () => {
    expect(parsePieceTime('2h30')).toBe(150)
    expect(parsePieceTime('2h 05')).toBe(125)
  })

  it('formato de relógio', () => {
    expect(parsePieceTime('1:30')).toBe(90)
    expect(parsePieceTime('0:45')).toBe(45)
  })

  it('soma trechos, como no tempo de preparação do produto', () => {
    expect(parsePieceTime('1h + 45m')).toBe(105)
    expect(parsePieceTime('1h + 0,5h')).toBe(90)
  })

  it('vazio é zero; o que não dá para ler é NaN', () => {
    expect(parsePieceTime('')).toBe(0)
    expect(parsePieceTime('   ')).toBe(0)
    expect(parsePieceTime(undefined)).toBe(0)
    expect(parsePieceTime('abc')).toBeNaN()
    expect(parsePieceTime('2x')).toBeNaN()
    expect(parsePieceTime('2h abc')).toBeNaN()
    expect(parsePieceTime('1:75')).toBeNaN()
    expect(parsePieceTime('+')).toBeNaN()
  })
})
