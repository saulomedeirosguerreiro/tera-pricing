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

export async function deleteSeller(seller: Pick<Seller, 'id' | 'image_path'>): Promise<void> {
  const { error } = await supabase.from('sellers').delete().eq('id', seller.id)
  if (error) throw error
  if (seller.image_path) await removePhotoFile(seller.image_path)
}

/** Uploads to org-assets/<organizationId>/sellers/<sellerId>-<timestamp>.<ext> (any member may
 *  write there). A new name on every upload keeps a replaced photo from sticking in the CDN cache. */
export async function uploadSellerPhoto(
  organizationId: string,
  sellerId: string,
  file: File,
): Promise<string> {
  const ext = file.type === 'image/webp' ? 'webp' : (file.name.split('.').pop() ?? 'jpg')
  const path = `${organizationId}/sellers/${sellerId}-${Date.now()}.${ext}`
  const { error } = await supabase.storage
    .from('org-assets')
    .upload(path, file, { contentType: file.type, cacheControl: '31536000' })
  if (error) throw error
  return path
}

/** Points the seller at a new photo (or none) and then drops the previous file from Storage. */
export async function setSellerPhoto(
  seller: Pick<Seller, 'id' | 'image_path'>,
  imagePath: string | null,
): Promise<void> {
  const { error } = await supabase
    .from('sellers')
    .update({ image_path: imagePath })
    .eq('id', seller.id)
  if (error) throw error
  if (seller.image_path && seller.image_path !== imagePath) await removePhotoFile(seller.image_path)
}

// Best effort: an orphan file is harmless, so a failed cleanup never fails the user's action.
async function removePhotoFile(path: string): Promise<void> {
  try {
    await supabase.storage.from('org-assets').remove([path])
  } catch {
    // ignore
  }
}
