import { supabase } from '../supabase/client'
import type { Tables } from '../../types/database'

/**
 * Notificações do sistema (hoje: lembretes de vencimento do financeiro). O banco cria uma por
 * pessoa (pg_cron, migration 039); o app só lê e marca como lida — a RLS mostra só as suas.
 */
export type AppNotification = Tables<'notifications'>

export const notificationKeys = {
  all: (orgId: string | undefined) => ['notifications', orgId] as const,
  list: (orgId: string | undefined) => ['notifications', orgId, 'list'] as const,
  unread: (orgId: string | undefined) => ['notifications', orgId, 'unread'] as const,
}

export const NOTIFICATIONS_PAGE = 30

export async function listNotifications(orgId: string): Promise<AppNotification[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(NOTIFICATIONS_PAGE)
  if (error) throw error
  return data
}

export async function countUnreadNotifications(orgId: string): Promise<number> {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', orgId)
    .is('read_at', null)
  if (error) throw error
  return count ?? 0
}

export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', id)
    .is('read_at', null)
  if (error) throw error
}

export async function markAllNotificationsRead(orgId: string): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('organization_id', orgId)
    .is('read_at', null)
  if (error) throw error
}
