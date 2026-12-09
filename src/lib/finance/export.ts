import {
  PAYMENT_SITUATION_LABEL,
  TRANSACTION_ORIGIN_LABEL,
  entryOpenAmount,
  entrySituation,
  entrySituationLabel,
  salePaymentSituation,
  transactionOrigin,
  transactionTotals,
} from './entries'

/**
 * Exportação: cada tela monta um documento neutro (colunas, linhas, totais) e os três formatos —
 * CSV, Excel e PDF — saem dele. Assim o que se exporta é exatamente o que o filtro mostra, e os
 * três arquivos contam a mesma história.
 */
export type ExportKind = 'text' | 'money' | 'date'
export type ExportColumn = {
  key: string
  label: string
  kind: ExportKind
  /** Largura relativa (em caracteres) para Excel e PDF. */
  width: number
}
export type ExportValue = string | number | null
export type ExportRow = Record<string, ExportValue>
export type ExportSection = {
  heading?: string
  columns: ExportColumn[]
  rows: ExportRow[]
  /** Linha de total: só as colunas de dinheiro que fazem sentido somar. */
  totals?: ExportRow
}
export type ExportDoc = {
  title: string
  /** Sem extensão. */
  fileName: string
  /** Empresa, período, filtros: uma informação por linha. */
  meta: string[]
  summary: { label: string; value: number }[]
  sections: ExportSection[]
}

const cents = (value: number) => Math.round(value * 100) / 100

export function dateBR(iso: string | null | undefined): string {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

function csvCell(value: ExportValue, kind: ExportKind): string {
  if (value == null || value === '') return ''
  if (kind === 'money' && typeof value === 'number') return value.toFixed(2).replace('.', ',')
  if (kind === 'date') return dateBR(String(value))
  const text = String(value)
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/**
 * CSV para importar em planilha ou sistema contábil: só a tabela principal, sem cabeçalho de
 * relatório. Separador `;` e vírgula decimal (padrão do Excel em pt-BR); quem grava acrescenta o
 * BOM para os acentos abrirem certos.
 */
export function toCsv(doc: ExportDoc): string {
  const section = doc.sections[0]
  if (!section) return ''
  const lines = [section.columns.map((c) => csvCell(c.label, 'text')).join(';')]
  for (const row of section.rows) {
    lines.push(section.columns.map((c) => csvCell(row[c.key] ?? null, c.kind)).join(';'))
  }
  return lines.join('\r\n')
}

type Range = { from: string; to: string } | null

export function periodLabel(range: Range): string {
  return range ? `${dateBR(range.from)} a ${dateBR(range.to)}` : 'Todo o período'
}

function fileName(base: string, range: Range): string {
  return range ? `${base}-${range.from}-a-${range.to}` : `${base}-tudo`
}

function sumOf(rows: ExportRow[], key: string): number {
  return cents(
    rows.reduce((total, row) => total + (typeof row[key] === 'number' ? row[key] : 0), 0),
  )
}

export type ExportContext = {
  company: string
  range: Range
  /** Filtros ativos além do período, já em texto ("Tipo: A pagar"). */
  filters: string[]
  today: string
}

function meta(context: ExportContext, periodName: string): string[] {
  return [
    context.company,
    `${periodName}: ${periodLabel(context.range)}`,
    ...(context.filters.length > 0 ? [`Filtros: ${context.filters.join(' · ')}`] : []),
    `Gerado em ${dateBR(context.today)}`,
  ]
}

type Named = { id: string; name: string }
const nameOf = (list: Named[], id: string | null) => list.find((item) => item.id === id)?.name ?? ''

// contas a pagar / receber ------------------------------------------------------------------------
type EntryRow = {
  direction: string
  counterparty_name: string | null
  description: string | null
  amount: number
  paid_amount: number
  due_date: string
  status: string
  settled_on: string | null
  category_id: string | null
  installment_number: number | null
  installment_count: number | null
}

export function entriesExport(
  entries: EntryRow[],
  categories: Named[],
  context: ExportContext,
): ExportDoc {
  const rows = entries.map((entry) => ({
    due: entry.due_date,
    type: entry.direction === 'receivable' ? 'A receber' : 'A pagar',
    party: entry.counterparty_name ?? '',
    description: entry.description ?? '',
    category: nameOf(categories, entry.category_id),
    installment: entry.installment_number
      ? `${entry.installment_number}/${entry.installment_count}`
      : '',
    amount: entry.amount,
    paid: entry.paid_amount,
    open: entryOpenAmount(entry),
    situation: entrySituationLabel(entrySituation(entry, context.today), entry.direction),
    settled: entry.settled_on,
  }))
  const active = entries.filter((entry) => entry.status !== 'cancelled')
  const openOf = (direction: string) =>
    cents(
      active
        .filter((entry) => entry.direction === direction)
        .reduce((total, entry) => total + entryOpenAmount(entry), 0),
    )
  return {
    title: 'Contas a pagar e a receber',
    fileName: fileName('contas-a-pagar-e-receber', context.range),
    meta: meta(context, 'Vencimento'),
    summary: [
      { label: 'A receber', value: openOf('receivable') },
      { label: 'A pagar', value: openOf('payable') },
      { label: 'Saldo previsto', value: cents(openOf('receivable') - openOf('payable')) },
    ],
    sections: [
      {
        columns: [
          { key: 'due', label: 'Vencimento', kind: 'date', width: 12 },
          { key: 'type', label: 'Tipo', kind: 'text', width: 11 },
          { key: 'party', label: 'Cliente / Fornecedor', kind: 'text', width: 26 },
          { key: 'description', label: 'Descrição', kind: 'text', width: 26 },
          { key: 'category', label: 'Categoria', kind: 'text', width: 16 },
          { key: 'installment', label: 'Parcela', kind: 'text', width: 8 },
          { key: 'amount', label: 'Valor', kind: 'money', width: 14 },
          { key: 'paid', label: 'Pago', kind: 'money', width: 14 },
          { key: 'open', label: 'Em aberto', kind: 'money', width: 14 },
          { key: 'situation', label: 'Situação', kind: 'text', width: 11 },
          { key: 'settled', label: 'Quitada em', kind: 'date', width: 12 },
        ],
        rows,
        totals: {
          due: 'Total',
          amount: sumOf(rows, 'amount'),
          paid: sumOf(rows, 'paid'),
          open: sumOf(rows, 'open'),
        },
      },
    ],
  }
}

// movimentações -----------------------------------------------------------------------------------
type MoveRow = {
  direction: string
  amount: number
  occurred_on: string
  description: string | null
  counterparty_name: string | null
  account_id: string
  category_id: string | null
  payment_method: string | null
  document_number: string | null
  entry_id: string | null
  transfer_id: string | null
}

type MoveLookups = {
  accounts: Named[]
  categories: Named[]
  methodLabel: (value: string | null) => string
}

function moveRows(transactions: MoveRow[], lookups: MoveLookups): ExportRow[] {
  return transactions.map((tx) => ({
    date: tx.occurred_on,
    description: tx.description ?? '',
    party: tx.counterparty_name ?? '',
    account: nameOf(lookups.accounts, tx.account_id),
    category: nameOf(lookups.categories, tx.category_id),
    method: tx.payment_method ? lookups.methodLabel(tx.payment_method) : '',
    origin: TRANSACTION_ORIGIN_LABEL[transactionOrigin(tx)],
    document: tx.document_number ?? '',
    inflow: tx.direction === 'in' ? tx.amount : null,
    outflow: tx.direction === 'out' ? tx.amount : null,
  }))
}

const MOVE_COLUMNS: ExportColumn[] = [
  { key: 'date', label: 'Data', kind: 'date', width: 12 },
  { key: 'description', label: 'Descrição', kind: 'text', width: 28 },
  { key: 'party', label: 'Cliente / Fornecedor', kind: 'text', width: 22 },
  { key: 'account', label: 'Conta', kind: 'text', width: 18 },
  { key: 'category', label: 'Categoria', kind: 'text', width: 16 },
  { key: 'method', label: 'Forma', kind: 'text', width: 12 },
  { key: 'origin', label: 'Origem', kind: 'text', width: 14 },
  { key: 'document', label: 'Documento', kind: 'text', width: 12 },
  { key: 'inflow', label: 'Entrada', kind: 'money', width: 14 },
  { key: 'outflow', label: 'Saída', kind: 'money', width: 14 },
]

/**
 * Extrato. `singleAccount`: a lista é de uma conta só, então transferências contam nos totais
 * (na empresa inteira elas se anulam e ficam de fora, como na tela).
 */
export function transactionsExport(
  transactions: MoveRow[],
  lookups: MoveLookups,
  context: ExportContext,
  singleAccount: boolean,
): ExportDoc {
  const rows = moveRows(transactions, lookups)
  const totals = transactionTotals(transactions, singleAccount)
  return {
    title: 'Movimentações',
    fileName: fileName('movimentacoes', context.range),
    meta: [
      ...meta(context, 'Data'),
      ...(singleAccount ? [] : ['Transferências entre contas não entram nos totais.']),
    ],
    summary: [
      { label: 'Entradas', value: totals.inflow },
      { label: 'Saídas', value: totals.outflow },
      { label: 'Saldo do período', value: totals.balance },
    ],
    sections: [
      {
        columns: MOVE_COLUMNS,
        rows,
        totals: { date: 'Total', inflow: totals.inflow, outflow: totals.outflow },
      },
    ],
  }
}

// vendas ------------------------------------------------------------------------------------------
type SaleRow = {
  sold_on: string
  order_number_snapshot: string | null
  customer_name_snapshot: string
  description: string | null
  total_amount: number
  received_amount: number
  receivable_open_amount: number
  status: string
}

export function salesExport(sales: SaleRow[], context: ExportContext): ExportDoc {
  const rows = sales.map((sale) => ({
    date: sale.sold_on,
    order: sale.order_number_snapshot ?? '',
    customer: sale.customer_name_snapshot,
    description: sale.description ?? '',
    total: sale.total_amount,
    received: sale.received_amount,
    open: sale.receivable_open_amount,
    situation:
      sale.status === 'cancelled'
        ? 'Cancelada'
        : PAYMENT_SITUATION_LABEL[salePaymentSituation(sale)],
  }))
  const active = rows.filter((row) => row.situation !== 'Cancelada')
  return {
    title: 'Vendas',
    fileName: fileName('vendas', context.range),
    meta: [...meta(context, 'Data da venda'), 'Vendas canceladas não entram nos totais.'],
    summary: [
      { label: 'Vendido', value: sumOf(active, 'total') },
      { label: 'Recebido', value: sumOf(active, 'received') },
      { label: 'A receber', value: sumOf(active, 'open') },
    ],
    sections: [
      {
        columns: [
          { key: 'date', label: 'Data', kind: 'date', width: 12 },
          { key: 'order', label: 'Pedido', kind: 'text', width: 11 },
          { key: 'customer', label: 'Cliente', kind: 'text', width: 28 },
          { key: 'description', label: 'Descrição', kind: 'text', width: 28 },
          { key: 'total', label: 'Total', kind: 'money', width: 14 },
          { key: 'received', label: 'Recebido', kind: 'money', width: 14 },
          { key: 'open', label: 'A receber', kind: 'money', width: 14 },
          { key: 'situation', label: 'Situação', kind: 'text', width: 11 },
        ],
        rows,
        totals: {
          date: 'Total',
          total: sumOf(active, 'total'),
          received: sumOf(active, 'received'),
          open: sumOf(active, 'open'),
        },
      },
    ],
  }
}

// fechamento de caixa -----------------------------------------------------------------------------
type ClosingLine = {
  account_name: string
  opening_balance: number
  total_in: number
  total_out: number
  expected_balance: number
  counted_balance: number | null
  difference: number | null
  note: string | null
}

type ClosingDay = {
  day: string
  total_in: number
  total_out: number
  closed_at: string | null
  notes: string | null
}

/** Termo de fechamento de um dia: o retrato guardado por conta e os lançamentos do dia. */
export function closingExport(
  day: ClosingDay,
  lines: ClosingLine[],
  transactions: MoveRow[],
  lookups: MoveLookups,
  company: string,
): ExportDoc {
  const closedAt = day.closed_at
    ? new Date(day.closed_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
    : ''
  const moves = moveRows(transactions, lookups)
  return {
    title: `Fechamento de caixa — ${dateBR(day.day)}`,
    fileName: `fechamento-de-caixa-${day.day}`,
    meta: [
      company,
      ...(closedAt ? [`Fechado em ${closedAt}`] : []),
      ...(day.notes ? [`Observações: ${day.notes}`] : []),
      'Transferências entre contas não entram no resumo do dia.',
    ],
    summary: [
      { label: 'Entradas', value: day.total_in },
      { label: 'Saídas', value: day.total_out },
      { label: 'Líquido', value: cents(day.total_in - day.total_out) },
    ],
    sections: [
      {
        heading: 'Saldo por conta',
        columns: [
          { key: 'account', label: 'Conta', kind: 'text', width: 22 },
          { key: 'opening', label: 'Saldo inicial', kind: 'money', width: 14 },
          { key: 'inflow', label: 'Entradas', kind: 'money', width: 14 },
          { key: 'outflow', label: 'Saídas', kind: 'money', width: 14 },
          { key: 'expected', label: 'Saldo esperado', kind: 'money', width: 14 },
          { key: 'counted', label: 'Conferido', kind: 'money', width: 14 },
          { key: 'difference', label: 'Diferença', kind: 'money', width: 12 },
          { key: 'note', label: 'Observação', kind: 'text', width: 26 },
        ],
        rows: lines.map((line) => ({
          account: line.account_name,
          opening: line.opening_balance,
          inflow: line.total_in,
          outflow: line.total_out,
          expected: line.expected_balance,
          counted: line.counted_balance,
          difference: line.difference,
          note: line.note ?? '',
        })),
        totals: {
          account: 'Total',
          opening: cents(lines.reduce((total, line) => total + line.opening_balance, 0)),
          expected: cents(lines.reduce((total, line) => total + line.expected_balance, 0)),
        },
      },
      {
        heading: 'Lançamentos do dia',
        columns: MOVE_COLUMNS.filter((column) => column.key !== 'date'),
        rows: moves,
      },
    ],
  }
}
