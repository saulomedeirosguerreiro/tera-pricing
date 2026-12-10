import { supabase } from '../supabase/client'
import type { Tables } from '../../types/database'
import type { CustomerInput } from '../validation/customers'
import { publicAssetUrl } from './organizations'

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

export async function deleteCustomer(customer: Pick<Customer, 'id' | 'image_path'>): Promise<void> {
  const { error } = await supabase.from('customers').delete().eq('id', customer.id)
  if (error) throw error
  if (customer.image_path) await removeImageFile(customer.image_path)
}

/** Uploads to org-assets/<organizationId>/customers/<customerId>-<timestamp>.<ext> (any member may
 *  write there). A new name on every upload keeps a replaced image from sticking in the CDN cache. */
export async function uploadCustomerImage(
  organizationId: string,
  customerId: string,
  file: File,
): Promise<string> {
  const ext = file.type === 'image/webp' ? 'webp' : (file.name.split('.').pop() ?? 'jpg')
  const path = `${organizationId}/customers/${customerId}-${Date.now()}.${ext}`
  const { error } = await supabase.storage
    .from('org-assets')
    .upload(path, file, { contentType: file.type, cacheControl: '31536000' })
  if (error) throw error
  return path
}

/** Points the customer at a new image (or none) and then drops the previous file from Storage. */
export async function setCustomerImage(
  customer: Pick<Customer, 'id' | 'image_path'>,
  imagePath: string | null,
): Promise<void> {
  const { error } = await supabase
    .from('customers')
    .update({ image_path: imagePath })
    .eq('id', customer.id)
  if (error) throw error
  if (customer.image_path && customer.image_path !== imagePath) {
    await removeImageFile(customer.image_path)
  }
}

// Best effort: an orphan file is harmless, so a failed cleanup never fails the user's action.
async function removeImageFile(path: string): Promise<void> {
  try {
    await supabase.storage.from('org-assets').remove([path])
  } catch {
    // ignore
  }
}

/** Public image URL per customer id, for avatars on screens that only hold `quote.customer_id`. */
export function customerImageUrls(
  customers: Pick<Customer, 'id' | 'image_path'>[] | undefined,
): Map<string, string> {
  const urls = new Map<string, string>()
  for (const customer of customers ?? []) {
    if (customer.image_path) urls.set(customer.id, publicAssetUrl(customer.image_path))
  }
  return urls
}
