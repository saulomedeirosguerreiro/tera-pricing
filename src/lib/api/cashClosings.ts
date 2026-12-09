import { supabase } from '../supabase/client'
import type { Tables } from '../../types/database'
import type { DayStatus } from '../finance/closing'

/** Um dia com movimentação ou com fechamento (view cash_day_summaries). */
export type CashDay = {
  day: string
  total_in: number
  total_out: number
  transaction_count: number
  status: DayStatus
  closing_id: string | null
  closed_at: string | null
  notes: string | null
  reopened_at: string | null
  reopen_reason: string | null
}

export type ClosingAccount = Tables<'cash_closing_accounts'>

export type CountedBalance = { account_id: string; counted_balance: number; note: string | null }

export async function listCashDays(organizationId: string): Promise<CashDay[]> {
  const { data, error } = await supabase
    .from('cash_day_summaries')
    .select('*')
    .eq('organization_id', organizationId)
    .order('day', { ascending: false })
  if (error) throw error
  return data as CashDay[]
}

/** O retrato por conta guardado no fechamento. */
export async function listClosingAccounts(closingId: string): Promise<ClosingAccount[]> {
  const { data, error } = await supabase
    .from('cash_closing_accounts')
    .select('*')
    .eq('closing_id', closingId)
    .order('account_name')
  if (error) throw error
  return data
}

/** `closeEarlier`: fecha junto, sem conferência, os dias pendentes anteriores. */
export async function closeCashDay(
  organizationId: string,
  day: string,
  counts: CountedBalance[],
  notes: string,
  closeEarlier: boolean,
): Promise<void> {
  const { error } = await supabase.rpc('close_cash_day', {
    p_organization_id: organizationId,
    p_date: day,
    p_counts: counts,
    p_notes: notes,
    p_close_earlier: closeEarlier,
  })
  if (error) throw error
}

/** Reabre o dia e os fechados depois dele. */
export async function reopenCashDay(
  organizationId: string,
  day: string,
  reason: string,
): Promise<void> {
  const { error } = await supabase.rpc('reopen_cash_day', {
    p_organization_id: organizationId,
    p_date: day,
    p_reason: reason,
  })
  if (error) throw error
}
