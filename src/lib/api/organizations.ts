import { supabase } from '../supabase/client'
import type { Tables } from '../../types/database'

export type Role = 'owner' | 'admin' | 'operator'
export type Organization = Tables<'organizations'>

export type Membership = {
  organizationId: string
  role: Role
  organization: Organization
}

/**
 * Every organization the current user belongs to, with their role in each. RLS already scopes
 * organization_members to rows involving orgs the caller is a member of; the explicit filter on
 * user_id additionally narrows it to just the caller's own membership rows (not every member of
 * those orgs — see docs/02-auth-e-equipe.md).
 */
export async function listMyMemberships(userId: string): Promise<Membership[]> {
  const { data, error } = await supabase
    .from('organization_members')
    .select('organization_id, role, organizations(*)')
    .eq('user_id', userId)

  if (error) throw error

  return (data ?? [])
    .filter((row) => row.organizations != null)
    .map((row) => ({
      organizationId: row.organization_id,
      role: row.role as Role,
      organization: row.organizations,
    }))
}

export async function createOrganization(name: string): Promise<string> {
  const slug = slugify(name)
  const { data, error } = await supabase.rpc('create_organization_with_owner', {
    p_name: name,
    p_slug: slug,
  })
  if (error) throw error
  return data
}

export type BrandingUpdate = Partial<
  Pick<Organization, 'logo_path' | 'brand_primary_color' | 'brand_accent_color'>
>

export async function updateBranding(organizationId: string, patch: BrandingUpdate) {
  const { error } = await supabase.from('organizations').update(patch).eq('id', organizationId)
  if (error) throw error
}

export type CompanyDetailsUpdate = Partial<
  Pick<
    Organization,
    | 'name'
    | 'default_model_rate'
    | 'default_commission_rate'
    | 'quantity_tiers'
    | 'doc_cnpj'
    | 'doc_phone'
    | 'doc_email'
    | 'doc_city'
  >
>

/** owner/admin only (RLS already enforces this on `organizations` UPDATE). */
export async function updateCompanyDetails(organizationId: string, patch: CompanyDetailsUpdate) {
  const { error } = await supabase.from('organizations').update(patch).eq('id', organizationId)
  if (error) throw error
}

/** Uploads to org-assets/<organizationId>/logo/logo-<timestamp>.<ext> — only owner/admin may write
 *  there (the policy keys off the `logo` segment, so the file has to stay in that folder). A new
 *  name on every upload keeps a replaced logo from sticking in the CDN cache. */
export async function uploadLogo(organizationId: string, file: File): Promise<string> {
  const ext = file.type === 'image/webp' ? 'webp' : (file.name.split('.').pop() ?? 'png')
  const path = `${organizationId}/logo/logo-${Date.now()}.${ext}`
  const { error } = await supabase.storage
    .from('org-assets')
    .upload(path, file, { contentType: file.type, cacheControl: '31536000' })
  if (error) throw error
  return path
}

/** Points the organization at a new logo (or none) and then drops the previous file from Storage. */
export async function setOrgLogo(
  org: Pick<Organization, 'id' | 'logo_path'>,
  logoPath: string | null,
): Promise<void> {
  await updateBranding(org.id, { logo_path: logoPath })
  if (org.logo_path && org.logo_path !== logoPath) await removeAssetFile(org.logo_path)
}

export function publicAssetUrl(path: string): string {
  return supabase.storage.from('org-assets').getPublicUrl(path).data.publicUrl
}

// Best effort: an orphan file is harmless, so a failed cleanup never fails the user's action.
export async function removeAssetFile(path: string): Promise<void> {
  try {
    await supabase.storage.from('org-assets').remove([path])
  } catch {
    // ignore
  }
}

function slugify(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const suffix = Math.random().toString(36).slice(2, 7)
  return base ? `${base}-${suffix}` : suffix
}
