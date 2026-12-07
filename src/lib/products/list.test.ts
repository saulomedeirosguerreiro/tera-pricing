import { describe, expect, it } from 'vitest'
import { normalizeSearch } from '../text'
import { buildB2bCsv, filterCounts, filterRows, paginate, type FilterableRow } from './list'

const rows: FilterableRow[] = [
  { name: 'Chaveiro', imagePath: 'a.png', colorCount: 2, margin: 0.38 },
  { name: 'Suporte', imagePath: null, colorCount: 1, margin: 0.2 },
  { name: 'Organizador', imagePath: null, colorCount: 3, margin: null },
]

describe('filtros da lista de produtos', () => {
  it('conta cada chip', () => {
    expect(filterCounts(rows)).toEqual({ all: 3, lowMargin: 1, multicolor: 2, noImage: 2 })
  })
  it('combina filtro e busca sem acento', () => {
    const result = filterRows(rows, 'noImage', normalizeSearch('ORGANIZ'), normalizeSearch)
    expect(result.map((r) => r.name)).toEqual(['Organizador'])
  })
})

describe('paginate', () => {
  const items = Array.from({ length: 19 }, (_, i) => i)
  it('calcula o intervalo exibido', () => {
    const page = paginate(items, 3)
    expect([page.from, page.to, page.total, page.pageCount]).toEqual([17, 19, 19, 3])
  })
  it('limita a página ao intervalo válido', () => {
    expect(paginate(items, 99).page).toBe(3)
    expect(paginate([], 1)).toMatchObject({ from: 0, to: 0, pageCount: 1 })
  })
})

describe('buildB2bCsv', () => {
  it('usa BOM, ; e vírgula decimal', () => {
    const csv = buildB2bCsv([1, 10], [{ name: 'Caixa; "grande"', prices: [24.9, null] }])
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv.split('\r\n')).toEqual(['﻿Produto;1 un;10 un', '"Caixa; ""grande""";24,90;'])
  })
})
