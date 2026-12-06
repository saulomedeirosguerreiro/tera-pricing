import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { listMyMemberships, type Membership } from '../api/organizations'

const ACTIVE_ORG_STORAGE_KEY = 'tera:activeOrgId'

type OrgContextValue = {
  memberships: Membership[]
  activeMembership: Membership | null
  loading: boolean
  setActiveOrgId: (orgId: string) => void
  refetch: () => Promise<unknown>
}

const OrgContext = createContext<OrgContextValue | undefined>(undefined)

/**
 * Which organization is "active" is pure UI convenience, persisted in localStorage — it never
 * grants access by itself. Every query still goes through RLS scoped by the row's own
 * organization_id, so picking the wrong active org in the UI just shows the wrong (but still
 * RLS-permitted) data, never someone else's.
 */
export function OrgProvider({ children }: { children: ReactNode }) {
  const { session, loading: authLoading } = useAuth()
  const userId = session?.user.id
  const queryClient = useQueryClient()
  const [activeOrgId, setActiveOrgIdState] = useState<string | null>(() =>
    localStorage.getItem(ACTIVE_ORG_STORAGE_KEY),
  )

  const { data: memberships, isLoading } = useQuery({
    queryKey: ['memberships', userId],
    queryFn: () => listMyMemberships(userId!),
    enabled: !!userId,
  })

  useEffect(() => {
    if (!userId) {
      // Signed out: drop any cached membership data so the next user never sees a stale list.
      // activeOrgId itself is left alone — `list` is empty here anyway, so the `stillValid`
      // check below already yields a null activeMembership without needing to reset state.
      queryClient.removeQueries({ queryKey: ['memberships'] })
      localStorage.removeItem(ACTIVE_ORG_STORAGE_KEY)
    }
  }, [userId, queryClient])

  const list = memberships ?? []
  const stillValid = !!userId && list.some((m) => m.organizationId === activeOrgId)
  const activeMembership = stillValid
    ? (list.find((m) => m.organizationId === activeOrgId) ?? null)
    : (list[0] ?? null)

  function setActiveOrgId(orgId: string) {
    localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, orgId)
    setActiveOrgIdState(orgId)
  }

  return (
    <OrgContext.Provider
      value={{
        memberships: list,
        activeMembership,
        loading: authLoading || (!!userId && isLoading),
        setActiveOrgId,
        refetch: () => queryClient.invalidateQueries({ queryKey: ['memberships', userId] }),
      }}
    >
      {children}
    </OrgContext.Provider>
  )
}

export function useOrg() {
  const ctx = useContext(OrgContext)
  if (!ctx) throw new Error('useOrg must be used inside <OrgProvider>')
  return ctx
}
