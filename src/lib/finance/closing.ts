import type { BadgeTone } from '../../components/ui/Badge'

/**
 * Fechamento de caixa: um por dia, cobrindo todas as contas. O banco é quem fecha e guarda o
 * retrato; aqui fica a prévia mostrada antes de fechar e a leitura da lista de dias.
 */
export type DayStatus = 'in_progress' | 'pending' | 'closed'

export const DAY_STATUS_LABEL: Record<DayStatus, string> = {
  in_progress: 'Em andamento',
  pending: 'Pendente',
  closed: 'Fechado',
}

export const DAY_STATUS_TONE: Record<DayStatus, BadgeTone> = {
  in_progress: 'blue',
  pending: 'orange',
  closed: 'green',
}

const cents = (value: number) => Math.round(value * 100) / 100

type AccountLike = {
  id: string
  name: string
  opening_balance: number
  archived_at: string | null
  created_at: string
}

type MoveLike = { account_id: string; direction: string; amount: number; occurred_on: string }

export type DayAccountLine = {
  accountId: string
  name: string
  opening: number
  inflow: number
  outflow: number
  expected: number
  moves: number
}

/** Data (America/Sao_Paulo) em que a conta foi criada: antes disso ela não entra no fechamento. */
function createdDay(createdAt: string): string {
  return new Date(createdAt).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

/**
 * Saldo inicial, entradas, saídas e saldo esperado de cada conta no dia. Por conta, transferência
 * conta (ela mexe no saldo). Mesma regra do close_cash_day no banco.
 */
export function dayAccountLines(
  accounts: AccountLike[],
  transactions: MoveLike[],
  day: string,
): DayAccountLine[] {
  return accounts
    .map((account) => {
      let before = 0
      let inflow = 0
      let outflow = 0
      let movesUntil = 0
      let moves = 0
      for (const tx of transactions) {
        if (tx.account_id !== account.id || tx.occurred_on > day) continue
        movesUntil += 1
        const signed = tx.direction === 'in' ? tx.amount : -tx.amount
        if (tx.occurred_on < day) before += signed
        else {
          moves += 1
          if (tx.direction === 'in') inflow += tx.amount
          else outflow += tx.amount
        }
      }
      const existed = createdDay(account.created_at) <= day || movesUntil > 0
      const shown = existed && (account.archived_at == null || movesUntil > 0)
      const opening = cents(account.opening_balance + before)
      return shown
        ? {
            accountId: account.id,
            name: account.name,
            opening,
            inflow: cents(inflow),
            outflow: cents(outflow),
            expected: cents(opening + inflow - outflow),
            moves,
          }
        : null
    })
    .filter((line): line is DayAccountLine => line != null)
}

/** Conferido − esperado; null enquanto nada foi informado. */
export function countedDifference(expected: number, counted: number): number | null {
  return Number.isFinite(counted) ? cents(counted - expected) : null
}

export function differenceLabel(difference: number): string {
  if (difference === 0) return 'Confere'
  return difference > 0 ? 'Sobra' : 'Falta'
}

type DayLike = { day: string; status: DayStatus }

/** Dias anteriores a `day` que ainda não foram fechados, do mais antigo ao mais novo. */
export function pendingBefore(days: DayLike[], day: string): string[] {
  return days
    .filter((d) => d.day < day && d.status !== 'closed')
    .map((d) => d.day)
    .sort()
}

/** O dia que o "Fechar caixa" sugere: o pendente mais antigo, senão hoje. */
export function suggestedDay(days: DayLike[], today: string): string {
  return (
    days
      .filter((d) => d.status === 'pending' && d.day <= today)
      .map((d) => d.day)
      .sort()[0] ?? today
  )
}

/** Quantos dias fechados (o próprio e os posteriores) uma reabertura de `day` desfaz. */
export function reopenCount(days: DayLike[], day: string): number {
  return days.filter((d) => d.day >= day && d.status === 'closed').length
}
