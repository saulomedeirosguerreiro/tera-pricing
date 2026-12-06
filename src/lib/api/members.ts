import { supabase } from '../supabase/client'
import type { Role } from './organizations'

export type OrgMember = {
  membershipId: string
  userId: string
  email: string
  role: Role
  createdAt: string
}

/** Via list_organization_members RPC — auth.users isn't reachable through PostgREST directly. */
export async function listMembers(organizationId: string): Promise<OrgMember[]> {
  const { data, error } = await supabase.rpc('list_organization_members', {
    p_org_id: organizationId,
  })
  if (error) throw error

  return (data ?? []).map((row) => ({
    membershipId: row.membership_id,
    userId: row.member_user_id,
    email: row.email,
    role: row.role as Role,
    createdAt: row.created_at,
  }))
}

/** Owner/admin only (enforced server-side in create_invitation). Returns the plaintext token
 *  exactly once — the UI must show/copy it immediately, it is never retrievable again. */
export async function createInvitation(
  organizationId: string,
  email: string,
  role: Role,
): Promise<string> {
  const { data, error } = await supabase.rpc('create_invitation', {
    p_org_id: organizationId,
    p_email: email,
    p_role: role,
  })
  if (error) throw error
  return data
}

export function buildInviteUrl(token: string): string {
  return `${window.location.origin}/invite/${token}`
}

export async function acceptInvitation(token: string): Promise<{ orgId: string; role: Role }> {
  const { data, error } = await supabase.rpc('accept_invitation', { p_token: token })
  if (error) throw error
  const row = data?.[0]
  if (!row) throw new Error('Convite inválido.')
  return { orgId: row.org_id, role: row.granted_role as Role }
}
