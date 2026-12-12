import { describe, expect, it } from 'vitest'
import { rowsToCsv } from './dataExport'

describe('rowsToCsv', () => {
  it('Excel pt-BR: BOM, ponto e vírgula, vírgula decimal e aspas quando precisa', () => {
    const csv = rowsToCsv([
      { name: 'Vaso; grande', total: 12.5, paid: true, tags: ['a'], note: null },
      { name: 'Diz "oi"', total: 3, paid: false, extra: 'só aqui' },
    ])
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv.slice(1).split('\r\n')).toEqual([
      'name;total;paid;tags;note;extra',
      '"Vaso; grande";12,5;sim;"[""a""]";;',
      '"Diz ""oi""";3;não;;;só aqui',
    ])
  })

  it('sem registros: só o BOM e uma linha vazia de cabeçalho', () => {
    expect(rowsToCsv([])).toBe('﻿')
  })
})
