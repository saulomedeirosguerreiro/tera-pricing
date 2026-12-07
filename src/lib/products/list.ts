export type ProductFilter = 'all' | 'lowMargin' | 'multicolor' | 'noImage'

export const LOW_MARGIN_THRESHOLD = 0.25
export const PRODUCTS_PAGE_SIZE = 8

export type FilterableRow = {
  name: string
  imagePath: string | null
  colorCount: number
  /** Fração (0.32 = 32%); null quando o papel não vê custos ou o cálculo falhou. */
  margin: number | null
}

export function matchesFilter(row: FilterableRow, filter: ProductFilter): boolean {
  switch (filter) {
    case 'lowMargin':
      return row.margin != null && Number.isFinite(row.margin) && row.margin < LOW_MARGIN_THRESHOLD
    case 'multicolor':
      return row.colorCount > 1
    case 'noImage':
      return !row.imagePath
    default:
      return true
  }
}

export function filterRows<T extends FilterableRow>(
  rows: T[],
  filter: ProductFilter,
  normalizedQuery: string,
  normalize: (text: string) => string,
): T[] {
  return rows.filter(
    (row) =>
      matchesFilter(row, filter) &&
      (!normalizedQuery || normalize(row.name).includes(normalizedQuery)),
  )
}

export function filterCounts(rows: FilterableRow[]): Record<ProductFilter, number> {
  return {
    all: rows.length,
    lowMargin: rows.filter((row) => matchesFilter(row, 'lowMargin')).length,
    multicolor: rows.filter((row) => matchesFilter(row, 'multicolor')).length,
    noImage: rows.filter((row) => matchesFilter(row, 'noImage')).length,
  }
}

export type Page<T> = {
  items: T[]
  page: number
  pageCount: number
  /** 1-based; 0 quando a lista está vazia. */
  from: number
  to: number
  total: number
}

export function paginate<T>(items: T[], page: number, size = PRODUCTS_PAGE_SIZE): Page<T> {
  const pageCount = Math.max(1, Math.ceil(items.length / size))
  const current = Math.min(Math.max(1, page), pageCount)
  const start = (current - 1) * size
  const slice = items.slice(start, start + size)
  return {
    items: slice,
    page: current,
    pageCount,
    from: slice.length ? start + 1 : 0,
    to: start + slice.length,
    total: items.length,
  }
}

function csvNumber(value: number | null): string {
  return value == null || !Number.isFinite(value) ? '' : value.toFixed(2).replace('.', ',')
}

function csvCell(text: string): string {
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** CSV da tabela B2B para Excel pt-BR: separador ';', vírgula decimal e BOM UTF-8. */
export function buildB2bCsv(
  tierList: number[],
  rows: { name: string; prices: (number | null)[] }[],
): string {
  const header = ['Produto', ...tierList.map((q) => `${q} un`)]
  const lines = [header, ...rows.map((row) => [row.name, ...row.prices.map(csvNumber)])]
  return '﻿' + lines.map((line) => line.map(csvCell).join(';')).join('\r\n')
}
