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

export type InvitationStatus = 'valid' | 'used' | 'expired'
export type InvitationPreview = {
  orgName: string
  email: string
  role: Role
  status: InvitationStatus
}

/** Public (anon too): what the invite link is for, so the page can show it before login. */
export async function peekInvitation(token: string): Promise<InvitationPreview | null> {
  const { data, error } = await supabase.rpc('peek_invitation', { p_token: token })
  if (error) throw error
  const row = data?.[0]
  if (!row) return null
  return {
    orgName: row.org_name,
    email: row.email,
    role: row.role as Role,
    status: row.status as InvitationStatus,
  }
}

export type PendingInvitation = { id: string; email: string; role: Role; expiresAt: string }

/** Owner/admin (RLS): invites not accepted yet, expired ones included. */
export async function listPendingInvitations(organizationId: string): Promise<PendingInvitation[]> {
  const { data, error } = await supabase
    .from('invitations')
    .select('id, email, role, expires_at')
    .eq('organization_id', organizationId)
    .is('accepted_at', null)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data.map((row) => ({
    id: row.id,
    email: row.email,
    role: row.role as Role,
    expiresAt: row.expires_at,
  }))
}

export async function revokeInvitation(id: string): Promise<void> {
  const { error } = await supabase.from('invitations').delete().eq('id', id)
  if (error) throw error
}

/** Owner/admin (RLS); owner role changes are owner-only (trigger protect_owner_role). */
export async function updateMemberRole(membershipId: string, role: Role): Promise<void> {
  const { error } = await supabase
    .from('organization_members')
    .update({ role })
    .eq('id', membershipId)
  if (error) throw error
}

export async function removeMember(membershipId: string): Promise<void> {
  const { error } = await supabase.from('organization_members').delete().eq('id', membershipId)
  if (error) throw error
}

export function inviteMessage(orgName: string, link: string): string {
  return `Você foi convidado para a ${orgName} na Tera Pricing. Acesse: ${link} (válido por 72 horas)`
}

export function whatsappShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`
}

export function emailShareUrl(email: string, orgName: string, message: string): string {
  const subject = `Convite para a ${orgName} na Tera Pricing`
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`
}

// The invite token survives login/signup/email confirmation in this browser, so a new user who
// lands on "/" after confirming is sent back to the invite instead of creating a company.
const PENDING_INVITE_KEY = 'tera.pendingInvite'

export function rememberInvite(token: string): void {
  localStorage.setItem(PENDING_INVITE_KEY, token)
}

export function pendingInvite(): string | null {
  return localStorage.getItem(PENDING_INVITE_KEY)
}

export function forgetInvite(): void {
  localStorage.removeItem(PENDING_INVITE_KEY)
}

/** "Vence em 3 dias" / "Vence em 5 horas" / "Vencido". */
export function inviteExpiryLabel(expiresAt: string, now: Date = new Date()): string {
  const hours = (new Date(expiresAt).getTime() - now.getTime()) / 3_600_000
  if (hours <= 0) return 'Vencido'
  if (hours < 24) {
    const h = Math.max(1, Math.floor(hours))
    return `Vence em ${h} ${h === 1 ? 'hora' : 'horas'}`
  }
  const d = Math.floor(hours / 24)
  return `Vence em ${d} ${d === 1 ? 'dia' : 'dias'}`
}
