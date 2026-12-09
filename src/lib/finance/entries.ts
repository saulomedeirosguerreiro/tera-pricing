import type { BadgeTone } from '../../components/ui/Badge'

/**
 * Leitura dos títulos (contas a pagar/receber), das movimentações e das vendas. O banco guarda só
 * o que é fato (valor, quanto foi pago, vencimento, cancelado ou não); a situação mostrada na tela
 * é derivada aqui.
 */
type EntryLike = {
  direction: string
  amount: number
  paid_amount: number
  due_date: string
  status: string
}

export type EntrySituation = 'pending' | 'partial' | 'overdue' | 'paid' | 'cancelled'

const cents = (value: number) => Math.round(value * 100) / 100

export function entryOpenAmount(
  entry: Pick<EntryLike, 'amount' | 'paid_amount' | 'status'>,
): number {
  return entry.status === 'cancelled' ? 0 : cents(entry.amount - entry.paid_amount)
}

export function entrySituation(entry: EntryLike, today: string): EntrySituation {
  if (entry.status === 'cancelled') return 'cancelled'
  if (entry.paid_amount >= entry.amount) return 'paid'
  if (entry.due_date < today) return 'overdue'
  return entry.paid_amount > 0 ? 'partial' : 'pending'
}

export function entrySituationLabel(situation: EntrySituation, direction: string): string {
  if (situation === 'paid') return direction === 'receivable' ? 'Recebida' : 'Paga'
  return { pending: 'Pendente', partial: 'Parcial', overdue: 'Vencida', cancelled: 'Cancelada' }[
    situation
  ]
}

export const ENTRY_SITUATION_TONE: Record<EntrySituation, BadgeTone> = {
  pending: 'orange',
  partial: 'blue',
  overdue: 'red',
  paid: 'green',
  cancelled: 'slate',
}

/** "vence hoje", "em 7 dias", "há 3 dias" — só para o que ainda está aberto. */
export function dueLabel(dueDate: string, today: string): string {
  const day = (value: string) => {
    const [y, m, d] = value.split('-').map(Number)
    return Date.UTC(y, m - 1, d) / 86_400_000
  }
  const diff = day(dueDate) - day(today)
  if (diff === 0) return 'vence hoje'
  if (diff > 0) return diff === 1 ? 'vence amanhã' : `em ${diff} dias`
  return diff === -1 ? 'venceu ontem' : `há ${-diff} dias`
}

export type EntryTotals = {
  payableOpen: number
  receivableOpen: number
  paid: number
  received: number
  dueToday: number
  overdue: number
}

export function entryTotals(entries: EntryLike[], today: string): EntryTotals {
  const totals = {
    payableOpen: 0,
    receivableOpen: 0,
    paid: 0,
    received: 0,
    dueToday: 0,
    overdue: 0,
  }
  for (const entry of entries) {
    if (entry.status === 'cancelled') continue
    const open = entry.amount - entry.paid_amount
    if (entry.direction === 'receivable') {
      totals.receivableOpen += open
      totals.received += entry.paid_amount
    } else {
      totals.payableOpen += open
      totals.paid += entry.paid_amount
    }
    if (open > 0 && entry.due_date === today) totals.dueToday += 1
    if (open > 0 && entry.due_date < today) totals.overdue += 1
  }
  return {
    ...totals,
    payableOpen: cents(totals.payableOpen),
    receivableOpen: cents(totals.receivableOpen),
    paid: cents(totals.paid),
    received: cents(totals.received),
  }
}

type TransactionLike = {
  direction: string
  amount: number
  entry_id: string | null
  transfer_id: string | null
}

export type TransactionOrigin = 'manual' | 'received' | 'paid' | 'transfer'

export function transactionOrigin(tx: TransactionLike): TransactionOrigin {
  if (tx.transfer_id) return 'transfer'
  if (tx.entry_id) return tx.direction === 'in' ? 'received' : 'paid'
  return 'manual'
}

export const TRANSACTION_ORIGIN_LABEL: Record<TransactionOrigin, string> = {
  manual: 'Lançamento',
  received: 'Conta recebida',
  paid: 'Conta paga',
  transfer: 'Transferência',
}

/**
 * Entradas, saídas e saldo de uma lista de movimentações. Transferências só contam quando a lista
 * é de uma conta só (`includeTransfers`): no total da empresa elas entram e saem, somando zero.
 */
export function transactionTotals(transactions: TransactionLike[], includeTransfers = false) {
  let inflow = 0
  let outflow = 0
  for (const tx of transactions) {
    if (tx.transfer_id && !includeTransfers) continue
    if (tx.direction === 'in') inflow += tx.amount
    else outflow += tx.amount
  }
  return { inflow: cents(inflow), outflow: cents(outflow), balance: cents(inflow - outflow) }
}

export const ACCOUNT_KIND_OPTIONS = [
  { value: 'checking', label: 'Conta corrente' },
  { value: 'savings', label: 'Poupança' },
  { value: 'cash', label: 'Dinheiro' },
  { value: 'digital', label: 'Carteira digital' },
] as const

export function accountKindLabel(kind: string): string {
  return ACCOUNT_KIND_OPTIONS.find((option) => option.value === kind)?.label ?? kind
}

export const ACCOUNT_COLORS = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#a855f7',
  '#f97316',
  '#06b6d4',
  '#84cc16',
  '#ec4899',
  '#64748b',
]

export type PaymentSituation = 'unpaid' | 'partial' | 'paid'

export const PAYMENT_SITUATION_LABEL: Record<PaymentSituation, string> = {
  unpaid: 'Em aberto',
  partial: 'Parcial',
  paid: 'Pago',
}

export const PAYMENT_SITUATION_TONE: Record<PaymentSituation, BadgeTone> = {
  unpaid: 'orange',
  partial: 'blue',
  paid: 'green',
}

type SaleLike = {
  total_amount: number
  received_amount: number
  receivable_open_amount: number
  status: string
}

export function salePaymentSituation(sale: SaleLike): PaymentSituation {
  if (sale.total_amount > 0 && sale.received_amount >= sale.total_amount) return 'paid'
  return sale.received_amount > 0 ? 'partial' : 'unpaid'
}

/** Quanto da venda ainda não tem previsão: nem recebido, nem em conta a receber. */
export function saleUnplannedAmount(sale: SaleLike): number {
  return cents(sale.total_amount - sale.received_amount - sale.receivable_open_amount)
}

/**
 * Recebido + a receber deveria fechar com o total da venda. Avisa quando falta previsão ou
 * quando o planejado passou do total (pedido alterado depois das parcelas).
 */
export function salePlanAlert(sale: SaleLike, format: (value: number) => string): string | null {
  if (sale.status === 'cancelled') {
    return sale.received_amount > 0
      ? `Venda cancelada com ${format(sale.received_amount)} recebidos: lance o estorno se devolver o valor.`
      : null
  }
  const unplanned = saleUnplannedAmount(sale)
  if (unplanned >= 0.01) return `${format(unplanned)} da venda ainda sem previsão de recebimento.`
  if (unplanned <= -0.01) {
    return `Recebido e a receber passam do total da venda em ${format(-unplanned)}: ajuste as parcelas.`
  }
  return null
}
