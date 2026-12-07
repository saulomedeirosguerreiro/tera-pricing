import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button } from '../../components/Button'
import { Icon } from '../../components/icons'
import { acceptInvitation } from '../../lib/api/members'
import { friendlyError } from '../../lib/errors'
import { useOrg } from '../../lib/org/OrgProvider'
import { AuthLayout } from '../auth/components/AuthLayout'
import { FormHeading, StatusBadgeIcon } from '../auth/components/FormHeading'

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

  return (
    <AuthLayout
      heroTitle="Sua equipe já está esperando."
      heroSubtitle="Aceite o convite para acessar os produtos, clientes e orçamentos da empresa."
    >
      {error ? (
        <div className="flex flex-1 flex-col items-center gap-[18px] text-center short:lg:gap-3.5">
          <StatusBadgeIcon>
            <Icon name="alert" size={28} />
          </StatusBadgeIcon>
          <FormHeading
            center
            title="Convite inválido"
            description="Pode ter expirado ou já ter sido usado. Peça um novo convite a quem administra a empresa."
          />
          <p role="alert" className="text-[13px] font-medium text-danger">
            {error}
          </p>
          <Button
            variant="secondary"
            size="lg"
            className="mt-auto w-full lg:mt-0"
            onClick={() => void navigate('/', { replace: true })}
          >
            Ir para o início
          </Button>
        </div>
      ) : (
        <div
          className="flex flex-1 flex-col items-center gap-[18px] py-6 text-center"
          role="status"
        >
          <StatusBadgeIcon>
            <Icon name="users" size={28} />
          </StatusBadgeIcon>
          <FormHeading center title="Aceitando convite…" description="Só um instante." />
        </div>
      )}
    </AuthLayout>
  )
}
