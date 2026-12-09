import { supabase } from '../supabase/client'
import type { Tables } from '../../types/database'
import type { Frequency } from '../finance/recurrence'
import type { RecurrenceInput } from '../validation/finance'

/** Modelo de conta recorrente; os títulos que ele gera são contas a pagar/receber comuns. */
export type Recurrence = Omit<Tables<'financial_recurrences'>, 'frequency' | 'direction'> & {
  frequency: Frequency
  direction: 'receivable' | 'payable'
}

export async function listRecurrences(organizationId: string): Promise<Recurrence[]> {
  const { data, error } = await supabase
    .from('financial_recurrences')
    .select('*')
    .eq('organization_id', organizationId)
    .order('description')
  if (error) throw error
  return data as Recurrence[]
}

/** O banco já gera os títulos dos próximos 60 dias ao criar. */
export async function createRecurrence(
  organizationId: string,
  input: RecurrenceInput,
): Promise<void> {
  const { error } = await supabase
    .from('financial_recurrences')
    .insert({ organization_id: organizationId, ...input })
  if (error) throw error
}

/** Vale para os títulos futuros ainda em aberto e sem pagamento. */
export async function updateRecurrence(id: string, input: RecurrenceInput): Promise<void> {
  const { error } = await supabase.from('financial_recurrences').update(input).eq('id', id)
  if (error) throw error
}

/** Pausar remove os títulos futuros em aberto; retomar gera de novo. */
export async function setRecurrenceActive(id: string, active: boolean): Promise<void> {
  const { error } = await supabase.from('financial_recurrences').update({ active }).eq('id', id)
  if (error) throw error
}

export async function deleteRecurrence(id: string): Promise<void> {
  const { error } = await supabase.from('financial_recurrences').delete().eq('id', id)
  if (error) throw error
}

/** Cria os títulos que faltam até 60 dias à frente. Idempotente; devolve quantos criou. */
export async function generateRecurringEntries(organizationId: string): Promise<number> {
  const { data, error } = await supabase.rpc('generate_recurring_entries', {
    p_organization_id: organizationId,
  })
  if (error) throw error
  return data ?? 0
}
