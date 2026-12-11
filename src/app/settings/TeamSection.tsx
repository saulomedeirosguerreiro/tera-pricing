import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../../components/EmptyState'
import { Icon } from '../../components/icons'
import { displayNameFromEmail, ROLE_LABEL } from '../../components/layout/nav'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Card, CardHeader } from '../../components/ui/Card'
import { useAuth } from '../../lib/auth/AuthProvider'
import {
  buildInviteUrl,
  createInvitation,
  inviteExpiryLabel,
  listMembers,
  listPendingInvitations,
  removeMember,
  revokeInvitation,
  updateMemberRole,
  type OrgMember,
  type PendingInvitation,
} from '../../lib/api/members'
import type { Role } from '../../lib/api/organizations'
import { friendlyError } from '../../lib/errors'
import { useOrg } from '../../lib/org/OrgProvider'
import { InviteSheet, type SharedInvite } from './InviteSheet'
import { useConfirm } from '../../components/ui/ConfirmDialog'

const ROLES: Role[] = ['operator', 'admin', 'owner']

export function TeamSection({ orgId, canManage }: { orgId: string; canManage: boolean }) {
  const { session } = useAuth()
  const { activeMembership } = useOrg()
  const myUserId = session?.user.id
  const isOwner = activeMembership?.role === 'owner'
  const orgName = activeMembership?.organization.name ?? ''
  const queryClient = useQueryClient()

  const [sheetOpen, setSheetOpen] = useState(false)
  const [shared, setShared] = useState<SharedInvite | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const members = useQuery({
    queryKey: ['members', orgId],
    queryFn: () => listMembers(orgId),
  })
  const invites = useQuery({
    queryKey: ['invitations', orgId],
    queryFn: () => listPendingInvitations(orgId),
    enabled: canManage,
  })

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['members', orgId] }),
      queryClient.invalidateQueries({ queryKey: ['invitations', orgId] }),
    ])

  /** Runs one row action, showing its error (pt-BR) under the list. */
  async function run(id: string, action: () => Promise<void>, fallback: string) {
    setBusyId(id)
    setMessage(null)
    try {
      await action()
      await refresh()
    } catch (err) {
      setMessage(friendlyError(err, fallback))
    } finally {
      setBusyId(null)
    }
  }

  // Owners manage everyone but themselves; admins manage admins/operators.
  const canEdit = (member: OrgMember) =>
    canManage && member.userId !== myUserId && (isOwner || member.role !== 'owner')

  function changeRole(member: OrgMember, role: Role) {
    void run(
      member.membershipId,
      () => updateMemberRole(member.membershipId, role),
      'Não foi possível alterar o papel.',
    )
  }

  const confirm = useConfirm()
  async function remove(member: OrgMember) {
    const ok = await confirm({
      title: `Remover ${member.email} da empresa?`,
      body: 'A pessoa perde o acesso na hora.',
      confirmLabel: 'Remover da empresa',
      danger: true,
    })
    if (!ok) return
    void run(
      member.membershipId,
      () => removeMember(member.membershipId),
      'Não foi possível remover.',
    )
  }

  function renew(invite: PendingInvitation) {
    void run(
      invite.id,
      async () => {
        const token = await createInvitation(orgId, invite.email, invite.role)
        setShared({ email: invite.email, link: buildInviteUrl(token) })
        setSheetOpen(true)
      },
      'Não foi possível gerar o novo link.',
    )
  }

  async function cancel(invite: PendingInvitation) {
    const ok = await confirm({
      title: `Cancelar o convite de ${invite.email}?`,
      body: 'O link deixa de funcionar.',
      confirmLabel: 'Cancelar convite',
      cancelLabel: 'Manter convite',
      danger: true,
    })
    if (!ok) return
    void run(invite.id, () => revokeInvitation(invite.id), 'Não foi possível cancelar o convite.')
  }

  const pending = invites.data ?? []

  return (
    <Card className="p-[22px]">
      <CardHeader
        title="Equipe"
        action={
          canManage ? (
            <Button
              size="sm"
              onClick={() => {
                setShared(null)
                setSheetOpen(true)
              }}
            >
              <Icon name="plus" size={14} strokeWidth={2.2} />
              Convidar pessoa
            </Button>
          ) : null
        }
      />
      {members.isLoading ? (
        <LoadingBlock />
      ) : members.isError ? (
        <ErrorState onRetry={() => void members.refetch()} />
      ) : members.data && members.data.length > 0 ? (
        <ul aria-label="Membros">
          {members.data.map((member) => (
            <li
              key={member.membershipId}
              className="flex flex-wrap items-center gap-3 border-t border-divider py-3 first:border-t-0"
            >
              <Avatar name={displayNameFromEmail(member.email)} size={38} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink">
                  {displayNameFromEmail(member.email)}
                  {member.userId === myUserId ? (
                    <span className="font-normal text-muted"> (você)</span>
                  ) : null}
                </span>
                <span className="block truncate text-xs text-muted">{member.email}</span>
              </span>
              {canEdit(member) ? (
                <span className="flex items-center gap-3 max-sm:w-full max-sm:pl-[50px]">
                  <select
                    aria-label={`Papel de ${member.email}`}
                    value={member.role}
                    disabled={busyId === member.membershipId}
                    onChange={(e) => changeRole(member, e.target.value as Role)}
                    className="h-9 rounded-lg border border-line-soft bg-white px-2 text-base text-ink max-sm:flex-1 sm:text-[13px]"
                  >
                    {ROLES.filter((r) => isOwner || r !== 'owner').map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABEL[role]}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="danger"
                    size="sm"
                    aria-label={`Remover ${member.email}`}
                    disabled={busyId === member.membershipId}
                    onClick={() => void remove(member)}
                    className="max-sm:h-9"
                  >
                    <Icon name="trash" size={14} />
                  </Button>
                </span>
              ) : (
                <Badge tone="gray" className="text-xs">
                  {ROLE_LABEL[member.role]}
                </Badge>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="users" title="Nenhuma pessoa na equipe ainda." />
      )}

      {canManage && pending.length > 0 ? (
        <section aria-label="Convites pendentes" className="mt-4 border-t border-divider pt-4">
          <h3 className="mb-1 text-[13px] font-semibold text-label">Convites pendentes</h3>
          <ul>
            {pending.map((invite) => {
              const expiry = inviteExpiryLabel(invite.expiresAt)
              return (
                <li
                  key={invite.id}
                  className="flex flex-wrap items-center gap-3 border-t border-divider py-3 first:border-t-0"
                >
                  <span className="flex size-[38px] shrink-0 items-center justify-center rounded-full bg-ice text-muted">
                    <Icon name="mail" size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">
                      {invite.email}
                    </span>
                    <span className="block text-xs text-muted">
                      {ROLE_LABEL[invite.role]} ·{' '}
                      <span className={expiry === 'Vencido' ? 'text-danger' : ''}>{expiry}</span>
                    </span>
                  </span>
                  <span className="flex items-center gap-3 max-sm:w-full max-sm:pl-[50px]">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busyId === invite.id}
                      onClick={() => renew(invite)}
                      className="max-sm:h-9 max-sm:flex-1"
                    >
                      Gerar novo link
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      aria-label={`Cancelar convite de ${invite.email}`}
                      disabled={busyId === invite.id}
                      onClick={() => void cancel(invite)}
                      className="max-sm:h-9"
                    >
                      <Icon name="trash" size={14} />
                    </Button>
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      {message ? (
        <p role="alert" className="mt-3 text-sm text-bad">
          {message}
        </p>
      ) : null}

      {canManage ? (
        <InviteSheet
          orgId={orgId}
          orgName={orgName}
          canInviteOwner={isOwner}
          open={sheetOpen}
          shared={shared}
          onShared={(invite) => {
            setShared(invite)
            void refresh()
          }}
          onClose={() => {
            setSheetOpen(false)
            setShared(null)
          }}
        />
      ) : null}
    </Card>
  )
}
