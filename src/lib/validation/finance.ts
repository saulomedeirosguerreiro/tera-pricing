import { z } from 'zod'
import { parseMoneyInput } from '../format'

/**
 * Formulários do financeiro. Valores em dinheiro chegam como texto digitado ("1.234,50") e saem
 * como número; campos opcionais vazios saem como `null`.
 */
const optionalText = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))
const optionalId = z.string().transform((v) => (v === '' ? null : v))
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data.')

const positiveMoney = z
  .string()
  .transform((v) => parseMoneyInput(v))
  .refine((v) => Number.isFinite(v) && v > 0, { message: 'Informe um valor maior que zero.' })
  .transform((v) => Math.round(v * 100) / 100)

const anyMoney = z
  .string()
  .transform((v) => (v.trim() === '' ? 0 : parseMoneyInput(v)))
  .refine((v) => Number.isFinite(v), { message: 'Valor inválido.' })
  .transform((v) => Math.round(v * 100) / 100)

export const accountSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome da conta.'),
  kind: z.enum(['checking', 'savings', 'cash', 'digital']),
  /** Só vale na criação: o banco não deixa mudar depois. */
  opening_balance: anyMoney,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  description: optionalText,
  is_default: z.boolean(),
})
export type AccountFormValues = z.input<typeof accountSchema>
export type AccountInput = z.output<typeof accountSchema>

/** Baixa de um título: quanto, quando, em qual conta. `max` = o que ainda está aberto. */
export function settlementSchema(max: number) {
  return z.object({
    amount: positiveMoney.refine((v) => v <= max + 0.001, {
      message: 'Valor maior que o que está em aberto.',
    }),
    occurred_on: isoDate,
    account_id: z.string().min(1, 'Escolha a conta.'),
    payment_method: optionalText,
  })
}
export type SettlementFormValues = z.input<ReturnType<typeof settlementSchema>>
export type SettlementInput = z.output<ReturnType<typeof settlementSchema>>

/** Lançamento direto (entrada ou saída sem título). */
export const transactionSchema = z.object({
  direction: z.enum(['in', 'out']),
  amount: positiveMoney,
  occurred_on: isoDate,
  account_id: z.string().min(1, 'Escolha a conta.'),
  payment_method: optionalText,
  description: z.string().trim().min(1, 'Descreva o lançamento.'),
  category_id: optionalId,
  sale_id: optionalId,
  counterparty_name: optionalText,
  document_number: optionalText,
  notes: optionalText,
})
export type TransactionFormValues = z.input<typeof transactionSchema>
export type TransactionInput = z.output<typeof transactionSchema>

export const transferSchema = z
  .object({
    from_account_id: z.string().min(1, 'Escolha a conta de origem.'),
    to_account_id: z.string().min(1, 'Escolha a conta de destino.'),
    amount: positiveMoney,
    occurred_on: isoDate,
    note: optionalText,
  })
  .refine((v) => v.from_account_id !== v.to_account_id, {
    message: 'Escolha duas contas diferentes.',
    path: ['to_account_id'],
  })
export type TransferFormValues = z.input<typeof transferSchema>
export type TransferInput = z.output<typeof transferSchema>

/** Edição de um título já criado. `min` = o que já foi pago (o valor não pode ficar abaixo). */
export function entryEditSchema(min: number) {
  return z.object({
    counterparty_name: optionalText,
    description: optionalText,
    amount: positiveMoney.refine((v) => v >= min - 0.001, {
      message: 'O valor não pode ser menor que o que já foi pago.',
    }),
    due_date: isoDate,
    category_id: optionalId,
    account_id: optionalId,
    payment_method: optionalText,
  })
}
export type EntryEditFormValues = z.input<ReturnType<typeof entryEditSchema>>
export type EntryEditInput = z.output<ReturnType<typeof entryEditSchema>>

/** Cabeçalho de um título novo (as parcelas são validadas por planRowsSchema). */
export const entryHeaderSchema = z.object({
  direction: z.enum(['receivable', 'payable']),
  counterparty_name: optionalText,
  description: optionalText,
  category_id: optionalId,
  sale_id: optionalId,
})
export type EntryHeaderFormValues = z.input<typeof entryHeaderSchema>
export type EntryHeaderInput = z.output<typeof entryHeaderSchema>

export const planRowSchema = z
  .object({
    amount: positiveMoney,
    due_date: isoDate,
    account_id: optionalId,
    payment_method: optionalText,
    paid: z.boolean(),
  })
  .refine((v) => !v.paid || v.account_id != null, {
    message: 'Escolha a conta em que o valor entrou ou saiu.',
    path: ['account_id'],
  })
export const planRowsSchema = z.array(planRowSchema).min(1, 'Inclua ao menos uma parcela.')
export type PlanRowFormValues = z.input<typeof planRowSchema>
export type PlanRowInput = z.output<typeof planRowSchema>

/** Venda avulsa (sem pedido). */
export const saleSchema = z.object({
  customer_name_snapshot: z.string().trim().min(1, 'Informe o cliente.'),
  customer_id: optionalId,
  description: optionalText,
  total_amount: positiveMoney,
  sold_on: isoDate,
})
export type SaleFormValues = z.input<typeof saleSchema>
export type SaleInput = z.output<typeof saleSchema>

/**
 * Recorrência. O término é uma escolha (`end_kind`); só o campo dela sai preenchido.
 */
export const recurrenceSchema = z
  .object({
    direction: z.enum(['receivable', 'payable']),
    counterparty_name: optionalText,
    description: z.string().trim().min(1, 'Descreva a conta (ex.: Aluguel).'),
    amount: positiveMoney,
    category_id: optionalId,
    account_id: optionalId,
    payment_method: optionalText,
    frequency: z.enum([
      'weekly',
      'biweekly',
      'monthly',
      'bimonthly',
      'quarterly',
      'semiannual',
      'yearly',
    ]),
    start_date: isoDate,
    end_kind: z.enum(['never', 'date', 'count']),
    end_date: z.string(),
    max_occurrences: z.string(),
  })
  .superRefine((value, ctx) => {
    if (value.end_kind === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value.end_date)) {
        ctx.addIssue({ code: 'custom', path: ['end_date'], message: 'Informe até quando.' })
      } else if (value.end_date < value.start_date) {
        ctx.addIssue({
          code: 'custom',
          path: ['end_date'],
          message: 'O término vem depois do primeiro vencimento.',
        })
      }
    }
    if (value.end_kind === 'count') {
      const count = Number(value.max_occurrences)
      if (!Number.isInteger(count) || count < 1 || count > 600) {
        ctx.addIssue({
          code: 'custom',
          path: ['max_occurrences'],
          message: 'Informe quantas vezes (1 a 600).',
        })
      }
    }
  })
  .transform(({ end_kind, end_date, max_occurrences, ...rest }) => ({
    ...rest,
    end_date: end_kind === 'date' ? end_date : null,
    max_occurrences: end_kind === 'count' ? Number(max_occurrences) : null,
  }))
export type RecurrenceFormValues = z.input<typeof recurrenceSchema>
export type RecurrenceInput = z.output<typeof recurrenceSchema>

/** Primeiro erro de cada campo, no formato que os formulários mostram. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.join('.')
    if (!(key in out)) out[key] = issue.message
  }
  return out
}
