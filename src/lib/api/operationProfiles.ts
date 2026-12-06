import { supabase } from '../supabase/client'
import type { Tables, TablesUpdate } from '../../types/database'

export type OperationProfile = Tables<'operation_profiles'>
export type OperationProfileOption = Tables<'operation_profile_options'>

/** owner/admin only — RLS blocks `operator` from reading this table at all. */
export async function listOperationProfiles(organizationId: string): Promise<OperationProfile[]> {
  const { data, error } = await supabase
    .from('operation_profiles')
    .select('*')
    .eq('organization_id', organizationId)
    .order('created_at')
  if (error) throw error
  return data
}

/** owner/admin only — used by the product simulator to run the calc engine client-side. */
export async function getOperationProfile(id: string): Promise<OperationProfile> {
  const { data, error } = await supabase
    .from('operation_profiles')
    .select('*')
    .eq('id', id)
    .single()
  if (error) throw error
  return data
}

/** Cost-free id/name projection — safe for any role, used by the product form's profile picker. */
export async function listOperationProfileOptions(
  organizationId: string,
): Promise<OperationProfileOption[]> {
  const { data, error } = await supabase
    .from('operation_profile_options')
    .select('*')
    .eq('organization_id', organizationId)
    .order('name')
  if (error) throw error
  return data
}

export async function createOperationProfile(organizationId: string): Promise<OperationProfile> {
  const { data, error } = await supabase
    .from('operation_profiles')
    .insert({ organization_id: organizationId, name: 'Nova operação' })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function duplicateOperationProfile(
  profile: OperationProfile,
): Promise<OperationProfile> {
  const { data, error } = await supabase
    .from('operation_profiles')
    .insert({
      organization_id: profile.organization_id,
      name: `${profile.name} (cópia)`,
      filament_price_kg: profile.filament_price_kg,
      kwh_price: profile.kwh_price,
      printer_watts: profile.printer_watts,
      printer_price: profile.printer_price,
      printer_life_hours: profile.printer_life_hours,
      maintenance_hour: profile.maintenance_hour,
      swap_seconds: profile.swap_seconds,
      machines: profile.machines,
      hours_per_day: profile.hours_per_day,
      labor_rate_hour: profile.labor_rate_hour,
      plate_setup_min: profile.plate_setup_min,
      order_setup_min: profile.order_setup_min,
      fail_rate_pct: profile.fail_rate_pct,
      price_mode: profile.price_mode,
      guard_pct: profile.guard_pct,
      profit_pct: profile.profit_pct,
      tax_on_top: profile.tax_on_top,
      margin_pct: profile.margin_pct,
      tax_pct: profile.tax_pct,
      fees_pct: profile.fees_pct,
      commission_pct: profile.commission_pct,
      round_step: profile.round_step,
      reseller_markup: profile.reseller_markup,
    })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateOperationProfile(
  id: string,
  patch: TablesUpdate<'operation_profiles'>,
): Promise<void> {
  const { error } = await supabase.from('operation_profiles').update(patch).eq('id', id)
  if (error) throw error
}

/**
 * products.operation_profile_id is ON DELETE RESTRICT (a product must always have a profile), so
 * any product still pointing at this profile is reassigned to another profile of the same
 * organization before the delete — same rule the original sketch's "Excluir modelo" button
 * enforced in the browser (btnOpDel in docs/esboco-original.html).
 */
export async function deleteOperationProfile(id: string, organizationId: string): Promise<void> {
  const profiles = await listOperationProfiles(organizationId)
  const fallback = profiles.find((profile) => profile.id !== id)
  if (!fallback) throw new Error('Mantenha pelo menos um modelo de operação.')

  const { error: reassignError } = await supabase
    .from('products')
    .update({ operation_profile_id: fallback.id })
    .eq('operation_profile_id', id)
  if (reassignError) throw reassignError

  const { error } = await supabase.from('operation_profiles').delete().eq('id', id)
  if (error) throw error
}
