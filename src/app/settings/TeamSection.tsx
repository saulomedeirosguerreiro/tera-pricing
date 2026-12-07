import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '../../components/Button'
import { Icon } from '../../components/icons'
import { displayNameFromEmail, ROLE_LABEL } from '../../components/layout/nav'
import { SelectField, TextField } from '../../components/TextField'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Card, CardHeader } from '../../components/ui/Card'
import { Sheet } from '../../components/ui/Sheet'
import { EmptyState, ErrorState, LoadingBlock } from '../../components/EmptyState'
import { buildInviteUrl, createInvitation, listMembers } from '../../lib/api/members'
import { friendlyError } from '../../lib/errors'
import { inviteSchema, type InviteInput } from '../../lib/validation/team'

const INVITE_FORM_ID = 'invite-form'

export function TeamSection({ orgId, canManage }: { orgId: string; canManage: boolean }) {
  const [inviting, setInviting] = useState(false)
  const members = useQuery({
    queryKey: ['members', orgId],
    queryFn: () => listMembers(orgId),
  })

  return (
    <Card className="p-[22px]">
      <CardHeader
        title="Equipe"
        action={
          canManage ? (
            <Button size="sm" onClick={() => setInviting(true)}>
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
        <ul>
          {members.data.map((member) => (
            <li
              key={member.membershipId}
              className="flex items-center gap-3 border-t border-divider py-3 first:border-t-0"
            >
              <Avatar name={displayNameFromEmail(member.email)} size={38} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink">
                  {displayNameFromEmail(member.email)}
                </span>
                <span className="block truncate text-xs text-muted">{member.email}</span>
              </span>
              <Badge tone="gray" className="text-xs">
                {ROLE_LABEL[member.role]}
              </Badge>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="users" title="Nenhuma pessoa na equipe ainda." />
      )}
      {canManage ? (
        <InviteSheet orgId={orgId} open={inviting} onClose={() => setInviting(false)} />
      ) : null}
    </Card>
  )
}

function InviteSheet({
  orgId,
  open,
  onClose,
}: {
  orgId: string
  open: boolean
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [inviteLink, setInviteLink] = useState<string | null>(null)
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteInput>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { role: 'operator' },
  })

  async function onInvite(values: InviteInput) {
    setInviteError(null)
    setInviteLink(null)
    setCopied(false)
    try {
      const token = await createInvitation(orgId, values.email, values.role)
      setInviteLink(buildInviteUrl(token))
      reset({ email: '', role: 'operator' })
      await queryClient.invalidateQueries({ queryKey: ['members', orgId] })
    } catch (err) {
      setInviteError(friendlyError(err, 'Não foi possível criar o convite.'))
    }
  }

  async function copyLink(link: string) {
    await navigator.clipboard.writeText(link)
    setCopied(true)
  }

  function close() {
    setInviteLink(null)
    setInviteError(null)
    onClose()
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      placement="center"
      title="Convidar pessoa"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close} className="max-sm:h-11">
            Fechar
          </Button>
          <Button
            type="submit"
            form={INVITE_FORM_ID}
            disabled={isSubmitting}
            className="max-sm:h-11"
          >
            {isSubmitting ? 'Convidando…' : 'Gerar convite'}
          </Button>
        </div>
      }
    >
      <form
        id={INVITE_FORM_ID}
        onSubmit={(e) => void handleSubmit(onInvite)(e)}
        noValidate
        className="flex flex-col gap-4"
      >
        <TextField
          label="E-mail"
          type="email"
          autoComplete="off"
          className="text-base sm:text-sm"
          error={errors.email?.message}
          {...register('email')}
        />
        <SelectField label="Papel" className="text-base sm:text-sm" {...register('role')}>
          <option value="operator">Operador</option>
          <option value="admin">Admin</option>
          <option value="owner">Proprietário</option>
        </SelectField>
        {inviteError ? (
          <p role="alert" className="text-sm text-bad">
            {inviteError}
          </p>
        ) : null}
        {inviteLink ? (
          <div className="flex flex-col gap-2 rounded-xl bg-ice p-3 text-sm">
            <p className="text-xs text-muted">
              Envie este link à pessoa. Ele aparece só agora — copie antes de fechar.
            </p>
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-ink">{inviteLink}</span>
              <Button variant="secondary" size="sm" onClick={() => void copyLink(inviteLink)}>
                <Icon name={copied ? 'check' : 'copy'} size={14} />
                {copied ? 'Copiado' : 'Copiar link'}
              </Button>
            </div>
          </div>
        ) : null}
      </form>
    </Sheet>
  )
}
