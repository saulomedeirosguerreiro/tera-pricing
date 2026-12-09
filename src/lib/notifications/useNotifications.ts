import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { canSeeCosts } from '../../components/layout/nav'
import {
  countUnreadNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notificationKeys,
} from '../api/notifications'
import { useOrg } from '../org/OrgProvider'

/** Sem push: o contador é consultado a cada minuto e quando a janela volta ao foco. */
const REFRESH_MS = 60_000

/**
 * Notificações da empresa ativa para quem as recebe (proprietário e admin). `withList` busca a
 * lista só quando o painel está aberto; o contador vem sempre.
 */
export function useNotifications({ withList = false }: { withList?: boolean } = {}) {
  const { activeMembership } = useOrg()
  const orgId = activeMembership?.organization.id
  const enabled = !!orgId && canSeeCosts(activeMembership?.role)
  const queryClient = useQueryClient()

  const unreadQuery = useQuery({
    queryKey: notificationKeys.unread(orgId),
    queryFn: () => countUnreadNotifications(orgId!),
    enabled,
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  })
  const listQuery = useQuery({
    queryKey: notificationKeys.list(orgId),
    queryFn: () => listNotifications(orgId!),
    enabled: enabled && withList,
    refetchOnWindowFocus: true,
  })

  const refresh = useCallback(
    () => queryClient.invalidateQueries({ queryKey: notificationKeys.all(orgId) }),
    [queryClient, orgId],
  )
  const markRead = useCallback(
    async (id: string) => {
      await markNotificationRead(id)
      await refresh()
    },
    [refresh],
  )
  const markAllRead = useCallback(async () => {
    if (!orgId) return
    await markAllNotificationsRead(orgId)
    await refresh()
  }, [orgId, refresh])

  return {
    enabled,
    unread: unreadQuery.data ?? 0,
    notifications: listQuery.data ?? [],
    loading: listQuery.isLoading,
    error: listQuery.isError,
    markRead,
    markAllRead,
  }
}
