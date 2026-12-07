import { supabase } from '../supabase/client'

/** Marca como pagas (só owner/admin; o banco ignora o que não estiver pendente). */
export async function markCommissionsPaid(quoteIds: string[], paidOn: string): Promise<number> {
  const { data, error } = await supabase.rpc('mark_commissions_paid', {
    p_quote_ids: quoteIds,
    p_paid_on: paidOn,
  })
  if (error) throw error
  return data
}

/** Volta a comissão paga para pendente, com o valor atual do pedido. */
export async function undoCommissionPayment(quoteId: string): Promise<void> {
  const { error } = await supabase.rpc('undo_commission_payment', { p_quote_id: quoteId })
  if (error) throw error
}
