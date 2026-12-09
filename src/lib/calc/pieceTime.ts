import { parseTime } from './parseTime'

const PLAIN_NUMBER = /^\d+(?:[.,]\d+)?$/
const CLOCK = /^(\d+):([0-5]?\d)$/
const UNIT = String.raw`\d+(?:[.,]\d+)?\s*(?:min|[dhms])`
const UNIT_PARTS = new RegExp(UNIT, 'g')
const HAS_UNIT = new RegExp(UNIT)

/**
 * Tempo de impressão de uma peça, em minutos, como a pessoa escreve: "2h30m", "2h30", "2:30",
 * "45m", "1h + 45m", "1,5h". Número puro é **hora** ("2" = 2 h, "2,5" = 2h30) — é o que o campo
 * da calculadora sempre aceitou. Diferente do `parseTime` do produto, em que número puro é minuto.
 *
 * Vazio dá 0; texto que não dá para ler dá NaN (a tela mostra erro em vez de calcular errado).
 */
export function parsePieceTime(input: string | null | undefined): number {
  const text = (input ?? '').trim().toLowerCase()
  if (text === '') return 0
  if (PLAIN_NUMBER.test(text)) return Number(text.replace(',', '.')) * 60
  const clock = CLOCK.exec(text)
  if (clock) return Number(clock[1]) * 60 + Number(clock[2])

  // "2h30" e "2h 30": os minutos depois das horas vêm sem a letra.
  const withUnits = text.replace(/(\d+(?:[.,]\d+)?\s*h)\s*(\d+)$/, '$1$2m')
  // Fora os trechos com unidade, só pode sobrar espaço e "+".
  if (!/^[\s+]*$/.test(withUnits.replace(UNIT_PARTS, ''))) return NaN
  if (!HAS_UNIT.test(withUnits)) return NaN
  // Vírgula decimal em qualquer trecho ("1h + 0,5h"); o parseTime só troca a primeira.
  return parseTime(withUnits.replace(/,/g, '.'))
}
