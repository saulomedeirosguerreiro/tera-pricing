import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useOrg } from './OrgProvider'
import { LoadingScreen } from '../../components/LoadingScreen'

/** UX-only guard: sends a signed-in user with zero organizations into onboarding. */
export function RequireOrg({ children }: { children: ReactNode }) {
  const { memberships, loading } = useOrg()

  if (loading) return <LoadingScreen />
  if (memberships.length === 0) return <Navigate to="/onboarding" replace />
  return <>{children}</>
}
