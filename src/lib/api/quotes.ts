import { supabase } from '../supabase/client'
import type { Tables } from '../../types/database'
import type { QuoteFormInput } from '../validation/quotes'
import type { QuoteStatus } from '../quotes/status'

export type Quote = Tables<'quotes'>
/** quote_items without cost_breakdown_snapshot — the view every role reads from (docs/05-orcamentos.md). */
export type QuoteItemLine = Tables<'quote_item_lines'>

/** "YYYY-NNN", same format as the original sketch's quoteNo(). Null before the row is inserted
 * (sequence_number/sequence_year are assigned by a trigger on insert). */
export function quoteNumber(quote: Quote): string {
  if (quote.sequence_year == null || quote.sequence_number == null) return '—'
  return `${quote.sequence_year}-${String(quote.sequence_number).padStart(3, '0')}`
}

export async function listQuotes(organizationId: string): Promise<Quote[]> {
  const { data, error } = await supabase
    .from('quotes')
    .select('*')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function getQuote(id: string): Promise<Quote> {
  const { data, error } = await supabase.from('quotes').select('*').eq('id', id).single()
  if (error) throw error
  return data
}

export type NewQuoteInput = {
  customer_id: string | null
  client_name_snapshot: string
  doc_type: 'quote' | 'order'
  payment_terms: string
  delivery_terms: string
  notes: string
  created_by: string | null
  /** Orçamento/pedido rápido: itens digitados (add_quick_quote_item) em vez do catálogo. */
  is_quick?: boolean
  /** Vendedor responsável (opcional) e o % de comissão da venda (só com vendedor). */
  seller_id?: string | null
  seller_name_snapshot?: string | null
  commission_rate?: number | null
}

export async function createQuote(organizationId: string, input: NewQuoteInput): Promise<Quote> {
  const { data, error } = await supabase
    .from('quotes')
    .insert({ organization_id: organizationId, ...input })
    .select()
    .single()
  if (error) throw error
  return data
}

export type QuoteHeaderPatch = QuoteFormInput & {
  customer_id: string | null
  client_name_snapshot: string
  /** Só vai no patch quando o vendedor muda (o nome guardado é o histórico). */
  seller_name_snapshot?: string | null
}

export async function updateQuote(id: string, patch: QuoteHeaderPatch): Promise<void> {
  const { error } = await supabase.from('quotes').update(patch).eq('id', id)
  if (error) throw error
}

/** Muda só a situação e/ou o tipo (stepper, "Converter em pedido", envio pelo WhatsApp). RLS
 * quotes_update já permite a qualquer membro da organização. */
export async function updateQuoteStatus(
  id: string,
  patch: { status?: QuoteStatus; doc_type?: 'quote' | 'order' },
): Promise<void> {
  const { error } = await supabase.from('quotes').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteQuote(id: string): Promise<void> {
  const { error } = await supabase.from('quotes').delete().eq('id', id)
  if (error) throw error
}

/** Item totals grouped by quote id — used by the list page to compute each quote's grand total
 * (items + modeling) via lib/quotes/totals.ts, without an N+1 query per row. */
export async function listQuoteItemTotalsByQuote(
  quoteIds: string[],
): Promise<Record<string, number[]>> {
  if (quoteIds.length === 0) return {}
  const { data, error } = await supabase
    .from('quote_item_lines')
    .select('quote_id, total_snapshot')
    .in('quote_id', quoteIds)
  if (error) throw error
  const map: Record<string, number[]> = {}
  for (const row of data) (map[row.quote_id] ??= []).push(row.total_snapshot)
  return map
}

export async function listQuoteItems(quoteId: string): Promise<QuoteItemLine[]> {
  const { data, error } = await supabase
    .from('quote_item_lines')
    .select('*')
    .eq('quote_id', quoteId)
    .order('created_at')
  if (error) throw error
  return data
}

/** Prices the product server-side (SECURITY DEFINER) and inserts the line — works for every
 * role, including operator, who cannot read operation_profiles. See docs/05-orcamentos.md. */
export async function addQuoteItem(
  quoteId: string,
  productId: string,
  quantity: number,
): Promise<string> {
  const { data, error } = await supabase.rpc('add_quote_item', {
    p_quote_id: quoteId,
    p_product_id: productId,
    p_quantity: quantity,
  })
  if (error) throw error
  return data
}

/** Item de orçamento rápido: nome, preço por unidade e quantidade digitados; total = preço × qtd
 * (calculado no banco). Só vale para quotes.is_quick — ver migration 20261206000020. */
export async function addQuickQuoteItem(
  quoteId: string,
  item: { name: string; unitPrice: number; quantity: number; imagePath?: string | null },
): Promise<string> {
  const { data, error } = await supabase.rpc('add_quick_quote_item', {
    p_quote_id: quoteId,
    p_name: item.name,
    p_unit_price: item.unitPrice,
    p_quantity: item.quantity,
    ...(item.imagePath ? { p_image_path: item.imagePath } : {}),
  })
  if (error) throw error
  return data
}

/** Uploads to org-assets/<organizationId>/quote-items/<uuid>.<ext> — any member may write there. */
export async function uploadQuoteItemImage(organizationId: string, file: File): Promise<string> {
  const ext = file.name.split('.').pop() ?? 'jpg'
  const path = `${organizationId}/quote-items/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage
    .from('org-assets')
    .upload(path, file, { upsert: false, contentType: file.type })
  if (error) throw error
  return path
}

/** `customTotal: null` reverts to the suggested total (the original sketch's "↺" button). The
 * generated type marks p_custom_total as non-nullable `number` because Postgres doesn't surface
 * per-parameter nullability for function args — the column itself is nullable numeric. */
export async function setQuoteItemTotal(itemId: string, customTotal: number | null): Promise<void> {
  const { error } = await supabase.rpc('set_quote_item_total', {
    p_item_id: itemId,
    p_custom_total: customTotal as number,
  })
  if (error) throw error
}

/** Desconto do item: 'percent' = % do preço da unidade; 'amount' = R$ por unidade. `null` remove. */
export async function setQuoteItemDiscount(
  itemId: string,
  discount: { kind: 'percent' | 'amount'; value: number } | null,
): Promise<void> {
  const { error } = await supabase.rpc('set_quote_item_discount', {
    p_item_id: itemId,
    // Postgres não expõe a nulabilidade dos argumentos; null remove o desconto (ver a migration).
    p_kind: (discount?.kind ?? null) as string,
    p_value: (discount?.value ?? null) as number,
  })
  if (error) throw error
}

export async function deleteQuoteItem(itemId: string): Promise<void> {
  const { error } = await supabase.from('quote_items').delete().eq('id', itemId)
  if (error) throw error
}

/** Custo por item (owner/admin). Lê quote_items direto — a RLS quote_items_select só devolve
 * linhas para owner/admin, então para operador a lista volta vazia, nunca com erro de custo. */
export type QuoteItemCost = {
  id: string
  quote_id: string
  product_id: string | null
  product_name: string
  quantity: number
  total: number
  unit_cost: number | null
}

export async function listQuoteItemCosts(quoteIds: string[]): Promise<QuoteItemCost[]> {
  if (quoteIds.length === 0) return []
  const { data, error } = await supabase
    .from('quote_items')
    .select(
      'id, quote_id, product_id, product_name_snapshot, quantity, total_snapshot, cost_breakdown_snapshot',
    )
    .in('quote_id', quoteIds)
  if (error) throw error
  return data.map((row) => {
    const snapshot = row.cost_breakdown_snapshot as { unit_cost?: unknown } | null
    const unitCost = typeof snapshot?.unit_cost === 'number' ? snapshot.unit_cost : null
    return {
      id: row.id,
      quote_id: row.quote_id,
      product_id: row.product_id,
      product_name: row.product_name_snapshot,
      quantity: row.quantity,
      total: row.total_snapshot,
      unit_cost: unitCost,
    }
  })
}

/** Linhas de itens (sem custo) de vários documentos — painel (mais orçados, ocupação). */
export async function listQuoteItemLinesByQuotes(quoteIds: string[]): Promise<QuoteItemLine[]> {
  if (quoteIds.length === 0) return []
  const { data, error } = await supabase
    .from('quote_item_lines')
    .select('*')
    .in('quote_id', quoteIds)
  if (error) throw error
  return data
}
