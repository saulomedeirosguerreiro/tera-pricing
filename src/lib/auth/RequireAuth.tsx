import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from './AuthProvider'
import { LoadingScreen } from '../../components/LoadingScreen'

/**
 * UX-only guard: redirects to /login when there is no session. The real authorization boundary
 * is Postgres RLS — a user who bypasses this component entirely still cannot read or write
 * anything they are not allowed to (see docs/01-banco-de-dados.md).
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  const location = useLocation()

  if (loading) return <LoadingScreen />
  if (!session) return <Navigate to="/login" state={{ from: location }} replace />
  return <>{children}</>
}
