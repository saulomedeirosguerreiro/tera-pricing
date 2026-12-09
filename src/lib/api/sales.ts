import { supabase } from '../supabase/client'
import type { Tables } from '../../types/database'
import type { PaymentSituation } from '../finance/entries'
import type { SaleInput } from '../validation/finance'

/**
 * Venda = o valor fechado com o cliente. A de um pedido nasce e é mantida pelo banco quando o
 * pedido é aceito; a avulsa é digitada. Os totais (recebido, a receber, custos pagos) vêm da view.
 */
export type Sale = Tables<'sales'> & {
  received_amount: number
  costs_paid_amount: number
  receivable_open_amount: number
  payable_open_amount: number
}

export async function listSales(organizationId: string): Promise<Sale[]> {
  const { data, error } = await supabase
    .from('sale_summaries')
    .select('*')
    .eq('organization_id', organizationId)
    .order('sold_on', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return data as Sale[]
}

export async function createSale(organizationId: string, input: SaleInput): Promise<string> {
  const { data, error } = await supabase
    .from('sales')
    .insert({ organization_id: organizationId, ...input })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

export async function updateSale(id: string, input: SaleInput): Promise<void> {
  const { error } = await supabase.from('sales').update(input).eq('id', id)
  if (error) throw error
}

export async function deleteSale(id: string): Promise<void> {
  const { error } = await supabase.from('sales').delete().eq('id', id)
  if (error) throw error
}

/** Situação do pagamento por pedido (qualquer membro lê; sem valores). */
export async function listQuotePaymentStatus(): Promise<Map<string, PaymentSituation>> {
  const { data, error } = await supabase.from('quote_payment_status').select('*')
  if (error) throw error
  return new Map(
    data
      .filter((row) => row.quote_id && row.payment_status)
      .map((row) => [row.quote_id as string, row.payment_status as PaymentSituation]),
  )
}
