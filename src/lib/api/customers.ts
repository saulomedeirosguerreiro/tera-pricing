import { supabase } from '../supabase/client'
import type { Tables } from '../../types/database'
import type { CustomerInput } from '../validation/customers'

export type Customer = Tables<'customers'>

export async function listCustomers(organizationId: string): Promise<Customer[]> {
  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('organization_id', organizationId)
    .order('name')
  if (error) throw error
  return data
}

export async function createCustomer(
  organizationId: string,
  input: CustomerInput,
): Promise<Customer> {
  const { data, error } = await supabase
    .from('customers')
    .insert({ organization_id: organizationId, ...input })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateCustomer(id: string, input: CustomerInput): Promise<void> {
  const { error } = await supabase.from('customers').update(input).eq('id', id)
  if (error) throw error
}

export async function deleteCustomer(id: string): Promise<void> {
  const { error } = await supabase.from('customers').delete().eq('id', id)
  if (error) throw error
}

/** Uploads to org-assets/<organizationId>/customers/<customerId>.<ext> — any member may write there. */
export async function uploadCustomerImage(
  organizationId: string,
  customerId: string,
  file: File,
): Promise<string> {
  const ext = file.name.split('.').pop() ?? 'jpg'
  const path = `${organizationId}/customers/${customerId}.${ext}`
  const { error } = await supabase.storage
    .from('org-assets')
    .upload(path, file, { upsert: true, contentType: file.type })
  if (error) throw error
  return path
}

export async function updateCustomerImagePath(id: string, imagePath: string): Promise<void> {
  const { error } = await supabase.from('customers').update({ image_path: imagePath }).eq('id', id)
  if (error) throw error
}
