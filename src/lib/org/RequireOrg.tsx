import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { pendingInvite } from '../api/members'
import { useOrg } from './OrgProvider'
import { LoadingScreen } from '../../components/LoadingScreen'

/** UX-only guard: sends a signed-in user with zero organizations into onboarding — or back to the
 *  invite they opened in this browser (e.g. after confirming the signup email), so an invited
 *  collaborator never ends up creating a company of their own. */
export function RequireOrg({ children }: { children: ReactNode }) {
  const { memberships, loading } = useOrg()

  if (loading) return <LoadingScreen />
  if (memberships.length === 0) {
    const invite = pendingInvite()
    return <Navigate to={invite ? `/invite/${invite}` : '/onboarding'} replace />
  }
  return <>{children}</>
}
