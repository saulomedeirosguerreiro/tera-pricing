import { supabase } from '../supabase/client'
import type { Tables } from '../../types/database'
import type { SellerInput } from '../validation/sellers'

export type Seller = Tables<'sellers'>

export async function listSellers(organizationId: string): Promise<Seller[]> {
  const { data, error } = await supabase
    .from('sellers')
    .select('*')
    .eq('organization_id', organizationId)
    .order('name')
  if (error) throw error
  return data
}

export async function createSeller(organizationId: string, input: SellerInput): Promise<Seller> {
  const { data, error } = await supabase
    .from('sellers')
    .insert({ organization_id: organizationId, ...input })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateSeller(id: string, input: SellerInput): Promise<void> {
  const { error } = await supabase.from('sellers').update(input).eq('id', id)
  if (error) throw error
}

export async function deleteSeller(id: string): Promise<void> {
  const { error } = await supabase.from('sellers').delete().eq('id', id)
  if (error) throw error
}
