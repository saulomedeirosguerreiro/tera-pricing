import { supabase } from '../supabase/client'

/**
 * "Exportar meus dados": um CSV por cadastro, com todas as colunas, para a empresa levar seus
 * dados mesmo sem assinatura ativa (o banco só bloqueia gravações; leitura continua liberada).
 */
export type DatasetKey = 'quotes' | 'customers' | 'products' | 'entries' | 'transactions' | 'sales'

export const DATASETS: {
  key: DatasetKey
  label: string
  table: string
  order: string
  /** Só proprietário/admin enxerga (financeiro e custos). */
  managersOnly: boolean
}[] = [
  {
    key: 'quotes',
    label: 'Orçamentos e pedidos',
    table: 'quotes',
    order: 'created_at',
    managersOnly: false,
  },
  { key: 'customers', label: 'Clientes', table: 'customers', order: 'name', managersOnly: false },
  { key: 'products', label: 'Produtos', table: 'products', order: 'name', managersOnly: false },
  {
    key: 'entries',
    label: 'Contas a pagar e a receber',
    table: 'financial_entries',
    order: 'due_date',
    managersOnly: true,
  },
  {
    key: 'transactions',
    label: 'Movimentações',
    table: 'financial_transactions',
    order: 'occurred_on',
    managersOnly: true,
  },
  { key: 'sales', label: 'Vendas', table: 'sales', order: 'sold_on', managersOnly: true },
]

const PAGE = 1000

type Row = Record<string, unknown>

async function fetchAll(table: string, order: string, organizationId: string): Promise<Row[]> {
  const rows: Row[] = []
  for (let from = 0; ; from += PAGE) {
    // Tabela escolhida da lista fixa acima; o cliente tipado não aceita nome dinâmico.
    const { data, error } = await supabase
      .from(table as 'customers')
      .select('*')
      .eq('organization_id', organizationId)
      .order(order as 'name')
      .order('id')
      .range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...(data as Row[]))
    if (!data || data.length < PAGE) return rows
  }
}

function cell(value: unknown): string {
  if (value == null) return ''
  let text: string
  if (typeof value === 'number') text = String(value).replace('.', ',')
  else if (typeof value === 'boolean') text = value ? 'sim' : 'não'
  else if (typeof value === 'string') text = value
  else text = JSON.stringify(value)
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** CSV para Excel pt-BR: separador `;`, vírgula decimal e BOM para os acentos. */
export function rowsToCsv(rows: Row[]): string {
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))]
  const lines = [
    columns.join(';'),
    ...rows.map((row) => columns.map((c) => cell(row[c])).join(';')),
  ]
  return '﻿' + lines.join('\r\n')
}

export async function exportDataset(key: DatasetKey, organizationId: string): Promise<number> {
  const dataset = DATASETS.find((d) => d.key === key)!
  const rows = await fetchAll(dataset.table, dataset.order, organizationId)
  const blob = new Blob([rowsToCsv(rows)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `tera-${dataset.table.replace(/_/g, '-')}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return rows.length
}
