import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button } from '../../components/Button'
import { Icon } from '../../components/icons'
import { ROLE_LABEL } from '../../components/layout/nav'
import { LoadingScreen } from '../../components/LoadingScreen'
import { useAuth } from '../../lib/auth/AuthProvider'
import {
  acceptInvitation,
  forgetInvite,
  peekInvitation,
  rememberInvite,
} from '../../lib/api/members'
import { friendlyError } from '../../lib/errors'
import { useOrg } from '../../lib/org/OrgProvider'
import { supabase } from '../../lib/supabase/client'
import { AuthLayout } from '../auth/components/AuthLayout'
import { FormError, FormHeading, StatusBadgeIcon } from '../auth/components/FormHeading'
import { track } from '../../lib/analytics/ga'

/**
 * Public page: shows which company and role the link is for, then lets the person create an
 * account, sign in, or (already signed in with the invited email) join. The token is kept in
 * localStorage so signup in this browser leads back here.
 */
export default function AcceptInvitePage() {
  const { token = '' } = useParams<{ token: string }>()
  const navigate = useNavigate()
  const { session, loading: authLoading } = useAuth()
  const { refetch, setActiveOrgId } = useOrg()
  const [accepting, setAccepting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const preview = useQuery({
    queryKey: ['invite', token],
    queryFn: () => peekInvitation(token),
    enabled: !!token,
    retry: false,
  })
  const invite = preview.data
  const valid = invite?.status === 'valid'

  useEffect(() => {
    if (preview.isSuccess) {
      if (valid) rememberInvite(token)
      else forgetInvite()
    }
  }, [preview.isSuccess, valid, token])

  async function accept() {
    setAccepting(true)
    setError(null)
    try {
      const { orgId } = await acceptInvitation(token)
      track('invite_accepted')
      forgetInvite()
      setActiveOrgId(orgId)
      await refetch()
      void navigate('/', { replace: true })
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível aceitar o convite.'))
      setAccepting(false)
    }
  }

  async function switchAccount() {
    await supabase.auth.signOut()
    void navigate(`/login?invite=${token}`, { replace: true })
  }

  if (authLoading || preview.isLoading) return <LoadingScreen />

  const sessionEmail = session?.user.email ?? ''
  const sameEmail = !!invite && sessionEmail.toLowerCase() === invite.email.toLowerCase()

  let body
  if (preview.isError || !invite || !valid) {
    body = (
      <div className="flex flex-1 flex-col items-center gap-[18px] text-center short:lg:gap-3.5">
        <StatusBadgeIcon>
          <Icon name="alert" size={28} />
        </StatusBadgeIcon>
        <FormHeading
          center
          title={invite?.status === 'used' ? 'Convite já usado' : 'Convite inválido'}
          description={
            invite?.status === 'used'
              ? 'Esse convite já foi aceito. Se for você, é só entrar com o seu e-mail e senha.'
              : 'Pode ter expirado ou sido substituído por um novo. Peça um novo convite a quem administra a empresa.'
          }
        />
        <Button
          variant="secondary"
          size="lg"
          className="mt-auto w-full lg:mt-0"
          onClick={() => void navigate(session ? '/' : '/login', { replace: true })}
        >
          {session ? 'Ir para o início' : 'Ir para o login'}
        </Button>
      </div>
    )
  } else {
    const invitation = (
      <>
        Você foi convidado para a <strong className="text-ink">{invite.orgName}</strong> como{' '}
        <strong className="text-ink">{ROLE_LABEL[invite.role]}</strong>.
      </>
    )
    body = (
      <div className="flex flex-1 flex-col items-center gap-[18px] text-center short:lg:gap-3.5">
        <StatusBadgeIcon>
          <Icon name="users" size={28} />
        </StatusBadgeIcon>
        {!session ? (
          <>
            <FormHeading center title="Convite para a equipe" description={invitation} />
            <p className="text-sm text-muted">
              Convite para <strong className="text-ink">{invite.email}</strong>
            </p>
            <div className="mt-auto flex w-full flex-col gap-2.5 lg:mt-0">
              <Button
                size="lg"
                className="w-full"
                onClick={() => void navigate(`/signup?invite=${token}`)}
              >
                Criar conta
              </Button>
              <Button
                variant="secondary"
                size="lg"
                className="w-full"
                onClick={() => void navigate(`/login?invite=${token}`)}
              >
                Já tenho conta
              </Button>
            </div>
          </>
        ) : sameEmail ? (
          <>
            <FormHeading center title="Convite para a equipe" description={invitation} />
            <FormError message={error} />
            <Button
              size="lg"
              className="mt-auto w-full lg:mt-0"
              disabled={accepting}
              onClick={() => void accept()}
            >
              {accepting ? 'Entrando…' : 'Entrar na empresa'}
            </Button>
          </>
        ) : (
          <>
            <FormHeading
              center
              title="Convite para outro e-mail"
              description={
                <>
                  Este convite é para <strong className="text-ink">{invite.email}</strong>. Você
                  entrou como <strong className="text-ink">{sessionEmail}</strong>.
                </>
              }
            />
            <Button
              size="lg"
              className="mt-auto w-full lg:mt-0"
              onClick={() => void switchAccount()}
            >
              Sair e entrar com outra conta
            </Button>
          </>
        )}
      </div>
    )
  }

  return (
    <AuthLayout
      heroTitle="Sua equipe já está esperando."
      heroSubtitle="Aceite o convite para acessar os produtos, clientes e orçamentos da empresa."
    >
      {body}
    </AuthLayout>
  )
}
