import { supabase } from '../supabase/client'
import type { Tables, TablesInsert } from '../../types/database'
import type { ProductInput } from '../validation/products'
import { removeAssetFile } from './organizations'

export type Product = Tables<'products'>
export type ProductFilament = Tables<'product_filaments'>
export type ProductWithFilaments = Product & { filaments: ProductFilament[] }

export async function listProducts(organizationId: string): Promise<Product[]> {
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('organization_id', organizationId)
    .order('created_at')
  if (error) throw error
  return data
}

/** Filamentos (cor e gramas por peça) de vários produtos — para o resumo de materiais do pedido. */
export async function listFilamentsForProducts(productIds: string[]): Promise<ProductFilament[]> {
  if (productIds.length === 0) return []
  const { data, error } = await supabase
    .from('product_filaments')
    .select('*')
    .in('product_id', productIds)
    .order('position')
  if (error) throw error
  return data
}

export async function getProduct(id: string): Promise<ProductWithFilaments> {
  const [{ data: product, error: productError }, { data: filaments, error: filamentsError }] =
    await Promise.all([
      supabase.from('products').select('*').eq('id', id).single(),
      supabase.from('product_filaments').select('*').eq('product_id', id).order('position'),
    ])
  if (productError) throw productError
  if (filamentsError) throw filamentsError
  return { ...product, filaments: filaments ?? [] }
}

function filamentRows(productId: string, filaments: ProductInput['filaments']) {
  return filaments.map((f, position): TablesInsert<'product_filaments'> => ({
    product_id: productId,
    position,
    color_hex: f.color_hex,
    model_grams: f.model_grams,
    support_grams: f.support_grams,
    purge_grams: f.purge_grams,
    tower_grams: f.tower_grams,
    price_per_kg: f.price_per_kg,
  }))
}

/**
 * Colunas de `products` e filamentos a gravar. Um acessório só tem nome e preço de venda: os
 * campos de impressão são zerados e ele fica sem modelo de operação e sem filamento — assim o
 * que o formulário guardava nos campos escondidos nunca chega ao banco.
 */
export function productColumns(input: ProductInput) {
  const { filaments, ...fields } = input
  if (input.kind === 'accessory') {
    return {
      columns: {
        kind: 'accessory',
        name: fields.name,
        sale_price: fields.sale_price,
        operation_profile_id: null,
        slice_time_raw: '0',
        prep_time_raw: '0',
        color_changes: 0,
        post_processing_min: 0,
        packaging_cost: 0,
      },
      filaments: [],
    }
  }
  return { columns: { ...fields, sale_price: null }, filaments }
}

export async function createProduct(organizationId: string, input: ProductInput): Promise<Product> {
  const { columns, filaments } = productColumns(input)
  const { data: product, error } = await supabase
    .from('products')
    .insert({ organization_id: organizationId, ...columns })
    .select()
    .single()
  if (error) throw error

  if (filaments.length) {
    const { error: filamentsError } = await supabase
      .from('product_filaments')
      .insert(filamentRows(product.id, filaments))
    if (filamentsError) throw filamentsError
  }

  return product
}

/**
 * Filaments are replaced wholesale (delete all, insert the submitted array) rather than diffed —
 * the form always submits the full list, so this stays simple and never leaves a stale row.
 */
export async function updateProduct(id: string, input: ProductInput): Promise<void> {
  const { columns, filaments } = productColumns(input)
  const { error } = await supabase.from('products').update(columns).eq('id', id)
  if (error) throw error

  const { error: deleteError } = await supabase
    .from('product_filaments')
    .delete()
    .eq('product_id', id)
  if (deleteError) throw deleteError

  if (!filaments.length) return
  const { error: insertError } = await supabase
    .from('product_filaments')
    .insert(filamentRows(id, filaments))
  if (insertError) throw insertError
}

export async function duplicateProduct(id: string): Promise<Product> {
  const original = await getProduct(id)
  const { data: product, error } = await supabase
    .from('products')
    .insert({
      organization_id: original.organization_id,
      operation_profile_id: original.operation_profile_id,
      kind: original.kind,
      sale_price: original.sale_price,
      name: `${original.name} (cópia)`,
      image_path: null,
      slice_time_raw: original.slice_time_raw,
      prep_time_raw: original.prep_time_raw,
      color_changes: original.color_changes,
      post_processing_min: original.post_processing_min,
      packaging_cost: original.packaging_cost,
    })
    .select()
    .single()
  if (error) throw error

  if (original.filaments.length) {
    const { error: filamentsError } = await supabase.from('product_filaments').insert(
      original.filaments.map((f): TablesInsert<'product_filaments'> => ({
        product_id: product.id,
        position: f.position,
        color_hex: f.color_hex,
        model_grams: f.model_grams,
        support_grams: f.support_grams,
        purge_grams: f.purge_grams,
        tower_grams: f.tower_grams,
        price_per_kg: f.price_per_kg,
      })),
    )
    if (filamentsError) throw filamentsError
  }

  return product
}

export async function deleteProduct(product: Pick<Product, 'id' | 'image_path'>): Promise<void> {
  const { error } = await supabase.from('products').delete().eq('id', product.id)
  if (error) throw error
  if (product.image_path) await removeAssetFile(product.image_path)
}

/** Uploads to org-assets/<organizationId>/products/<productId>-<timestamp>.<ext> (any member may
 *  write there). A new name on every upload keeps a replaced photo from sticking in the CDN cache. */
export async function uploadProductImage(
  organizationId: string,
  productId: string,
  file: File,
): Promise<string> {
  const ext = file.type === 'image/webp' ? 'webp' : (file.name.split('.').pop() ?? 'jpg')
  const path = `${organizationId}/products/${productId}-${Date.now()}.${ext}`
  const { error } = await supabase.storage
    .from('org-assets')
    .upload(path, file, { contentType: file.type, cacheControl: '31536000' })
  if (error) throw error
  return path
}

/** Points the product at a new photo (or none) and then drops the previous file from Storage. */
export async function setProductImage(
  product: Pick<Product, 'id' | 'image_path'>,
  imagePath: string | null,
): Promise<void> {
  const { error } = await supabase
    .from('products')
    .update({ image_path: imagePath })
    .eq('id', product.id)
  if (error) throw error
  if (product.image_path && product.image_path !== imagePath) {
    await removeAssetFile(product.image_path)
  }
}
