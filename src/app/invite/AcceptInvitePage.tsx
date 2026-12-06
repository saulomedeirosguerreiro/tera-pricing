import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { AuthCard } from '../../components/AuthCard'
import { LoadingScreen } from '../../components/LoadingScreen'
import { acceptInvitation } from '../../lib/api/members'
import { friendlyError } from '../../lib/errors'
import { useOrg } from '../../lib/org/OrgProvider'

export default function AcceptInvitePage() {
  const { token } = useParams<{ token: string }>()
  const navigate = useNavigate()
  const { refetch, setActiveOrgId } = useOrg()
  const [error, setError] = useState<string | null>(null)
  // StrictMode double-invokes effects in dev; accept_invitation is single-use, so a second real
  // call for the same token would fail with "invitation already used" even on a successful first
  // call. This ref makes sure we only ever fire the RPC once per mount.
  const fired = useRef(false)

  useEffect(() => {
    if (fired.current || !token) return
    fired.current = true
    void acceptInvitation(token)
      .then(({ orgId }) => {
        setActiveOrgId(orgId)
        void refetch()
        void navigate('/', { replace: true })
      })
      .catch((err: Error) => setError(friendlyError(err, 'Não foi possível aceitar o convite.')))
  }, [token, navigate, refetch, setActiveOrgId])

  if (error) {
    return (
      <AuthCard title="Convite inválido">
        <p className="text-sm text-bad">{error}</p>
        <p className="mt-2 text-sm text-muted">
          Pode ter expirado ou já ter sido usado. Peça um novo convite a quem administra a empresa.
        </p>
      </AuthCard>
    )
  }

  return <LoadingScreen />
}
