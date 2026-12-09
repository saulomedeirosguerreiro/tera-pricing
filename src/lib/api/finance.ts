import type { QueryClient } from '@tanstack/react-query'
import { supabase } from '../supabase/client'
import { attachmentPaths, removeAttachmentFiles } from './attachments'
import type { Tables } from '../../types/database'
import type {
  AccountInput,
  EntryEditInput,
  EntryHeaderInput,
  PlanRowInput,
  SettlementInput,
  TransactionInput,
  TransferInput,
} from '../validation/finance'

/**
 * Financeiro: contas/caixas, categorias, títulos (a pagar/receber) e movimentações. Tudo é
 * owner/admin no banco (RLS); o saldo e o quanto já foi pago de um título são calculados lá.
 */
export type FinancialAccount = Tables<'financial_accounts'> & { balance: number }
export type FinancialCategory = Tables<'financial_categories'>
export type FinancialEntry = Tables<'financial_entries'>
export type FinancialTransaction = Tables<'financial_transactions'>

export const financeKeys = {
  accounts: (orgId: string | undefined) => ['finance-accounts', orgId] as const,
  categories: (orgId: string | undefined) => ['finance-categories', orgId] as const,
  entries: (orgId: string | undefined) => ['finance-entries', orgId] as const,
  transactions: (orgId: string | undefined) => ['finance-transactions', orgId] as const,
  sales: (orgId: string | undefined) => ['sales', orgId] as const,
  paymentStatus: (orgId: string | undefined) => ['quote-payment-status', orgId] as const,
  attachments: (orgId: string | undefined) => ['finance-attachments', orgId] as const,
  recurrences: (orgId: string | undefined) => ['finance-recurrences', orgId] as const,
  cashDays: (orgId: string | undefined) => ['finance-cash-days', orgId] as const,
  closingAccounts: (closingId: string | null) => ['finance-closing-accounts', closingId] as const,
}

/** Uma baixa mexe em saldo, título, venda, situação do pedido e comissão: recarrega tudo. */
export async function invalidateFinance(queryClient: QueryClient, orgId: string): Promise<void> {
  await Promise.all(
    [
      financeKeys.accounts(orgId),
      financeKeys.entries(orgId),
      financeKeys.transactions(orgId),
      financeKeys.sales(orgId),
      financeKeys.paymentStatus(orgId),
      financeKeys.cashDays(orgId),
      financeKeys.attachments(orgId),
      financeKeys.recurrences(orgId),
      ['quotes', orgId] as const,
    ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  )
}

// contas ---------------------------------------------------------------------------------------
export async function listAccounts(organizationId: string): Promise<FinancialAccount[]> {
  const { data, error } = await supabase
    .from('financial_account_balances')
    .select('*')
    .eq('organization_id', organizationId)
    .order('name')
  if (error) throw error
  return data as FinancialAccount[]
}

export async function createAccount(organizationId: string, input: AccountInput): Promise<void> {
  const { error } = await supabase
    .from('financial_accounts')
    .insert({ organization_id: organizationId, ...input })
  if (error) throw error
}

export async function updateAccount(
  id: string,
  input: Omit<AccountInput, 'opening_balance'>,
): Promise<void> {
  const { error } = await supabase.from('financial_accounts').update(input).eq('id', id)
  if (error) throw error
}

export async function setAccountArchived(id: string, archived: boolean): Promise<void> {
  const { error } = await supabase
    .from('financial_accounts')
    .update(
      archived
        ? { archived_at: new Date().toISOString(), is_default: false }
        : { archived_at: null },
    )
    .eq('id', id)
  if (error) throw error
}

export async function deleteAccount(id: string): Promise<void> {
  const { error } = await supabase.from('financial_accounts').delete().eq('id', id)
  if (error) throw error
}

// categorias -----------------------------------------------------------------------------------
export async function listCategories(organizationId: string): Promise<FinancialCategory[]> {
  const { data, error } = await supabase
    .from('financial_categories')
    .select('*')
    .eq('organization_id', organizationId)
    .order('name')
  if (error) throw error
  return data
}

// títulos --------------------------------------------------------------------------------------
export async function listEntries(organizationId: string): Promise<FinancialEntry[]> {
  const { data, error } = await supabase
    .from('financial_entries')
    .select('*')
    .eq('organization_id', organizationId)
    .order('due_date')
    .order('installment_number', { nullsFirst: true })
  if (error) throw error
  return data
}

export type InstallmentHeader = Omit<EntryHeaderInput, 'sale_id'> & {
  sale_id: string | null
  customer_id?: string | null
}

/** Cria as parcelas de uma vez; as marcadas como pagas já entram com a movimentação. */
export async function createInstallments(
  organizationId: string,
  header: InstallmentHeader,
  rows: (PlanRowInput & { paid_on?: string })[],
): Promise<void> {
  const { error } = await supabase.rpc('create_installments', {
    p_header: { organization_id: organizationId, ...header },
    p_rows: rows,
  })
  if (error) throw error
}

export async function updateEntry(id: string, input: EntryEditInput): Promise<void> {
  const { error } = await supabase.from('financial_entries').update(input).eq('id', id)
  if (error) throw error
}

export async function setEntryCancelled(id: string, cancelled: boolean): Promise<void> {
  const { error } = await supabase
    .from('financial_entries')
    .update({ status: cancelled ? 'cancelled' : 'open' })
    .eq('id', id)
  if (error) throw error
}

export async function deleteEntry(id: string): Promise<void> {
  const files = await attachmentPaths({ entry_id: id })
  const { error } = await supabase.from('financial_entries').delete().eq('id', id)
  if (error) throw error
  await removeAttachmentFiles(files)
}

// movimentações --------------------------------------------------------------------------------
export async function listTransactions(organizationId: string): Promise<FinancialTransaction[]> {
  const { data, error } = await supabase
    .from('financial_transactions')
    .select('*')
    .eq('organization_id', organizationId)
    .order('occurred_on', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

/**
 * Baixa (total ou parcial) de um título: a direção e a venda vêm do próprio título. Devolve o id
 * da movimentação criada (é nela que o comprovante é anexado).
 */
export async function settleEntry(
  entry: Pick<FinancialEntry, 'id' | 'organization_id' | 'direction' | 'description'>,
  input: SettlementInput,
): Promise<string> {
  const { data, error } = await supabase
    .from('financial_transactions')
    .insert({
      organization_id: entry.organization_id,
      entry_id: entry.id,
      direction: entry.direction === 'receivable' ? 'in' : 'out',
      description: entry.description,
      ...input,
    })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

export async function createTransaction(
  organizationId: string,
  input: TransactionInput,
): Promise<string> {
  const { data, error } = await supabase
    .from('financial_transactions')
    .insert({ organization_id: organizationId, ...input })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

/** Apaga a movimentação. Se era a baixa de um título, ele reabre; se era transferência, saem as duas pontas. */
export async function deleteTransaction(id: string): Promise<void> {
  const files = await attachmentPaths({ transaction_id: id })
  const { error } = await supabase.from('financial_transactions').delete().eq('id', id)
  if (error) throw error
  await removeAttachmentFiles(files)
}

export async function createTransfer(input: TransferInput): Promise<void> {
  const { error } = await supabase.rpc('create_transfer', {
    p_from_account_id: input.from_account_id,
    p_to_account_id: input.to_account_id,
    p_amount: input.amount,
    p_date: input.occurred_on,
    p_note: input.note ?? undefined,
  })
  if (error) throw error
}
