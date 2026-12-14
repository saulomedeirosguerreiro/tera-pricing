import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '../../components/Button'
import { Icon } from '../../components/icons'
import { SelectField, TextField } from '../../components/TextField'
import { Sheet } from '../../components/ui/Sheet'
import {
  buildInviteUrl,
  createInvitation,
  emailShareUrl,
  inviteMessage,
  whatsappShareUrl,
} from '../../lib/api/members'
import { friendlyError } from '../../lib/errors'
import { inviteSchema, type InviteInput } from '../../lib/validation/team'
import { ActionRow } from '../../components/ui/ActionRow'
import { track } from '../../lib/analytics/ga'

const INVITE_FORM_ID = 'invite-form'

export type SharedInvite = { email: string; link: string }

/** Generates an invite and, once there is a link, offers WhatsApp / e-mail / copy. Opening it with
 *  `shared` already set (e.g. "Gerar novo link") skips straight to sharing. */
export function InviteSheet({
  orgId,
  orgName,
  canInviteOwner,
  open,
  shared,
  onShared,
  onClose,
}: {
  orgId: string
  orgName: string
  canInviteOwner: boolean
  open: boolean
  shared: SharedInvite | null
  onShared: (invite: SharedInvite) => void
  onClose: () => void
}) {
  const [inviteError, setInviteError] = useState<string | null>(null)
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
    try {
      const token = await createInvitation(orgId, values.email, values.role)
      track('invite_sent', { role: values.role })
      reset({ email: '', role: 'operator' })
      onShared({ email: values.email.trim().toLowerCase(), link: buildInviteUrl(token) })
    } catch (err) {
      setInviteError(friendlyError(err, 'Não foi possível criar o convite.'))
    }
  }

  function close() {
    setInviteError(null)
    onClose()
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      placement="center"
      fit
      title={shared ? 'Enviar convite' : 'Convidar pessoa'}
      footer={
        <ActionRow>
          <Button variant="secondary" onClick={close} className="max-sm:h-11">
            Fechar
          </Button>
          {shared ? null : (
            <Button
              type="submit"
              form={INVITE_FORM_ID}
              disabled={isSubmitting}
              className="max-sm:h-11"
            >
              {isSubmitting ? 'Gerando…' : 'Gerar convite'}
            </Button>
          )}
        </ActionRow>
      }
    >
      {shared ? (
        <SharePanel orgName={orgName} invite={shared} />
      ) : (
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
            inputMode="email"
            autoCapitalize="none"
            className="text-base sm:text-sm"
            hint="O convite vale só para este e-mail."
            error={errors.email?.message}
            {...register('email')}
          />
          <SelectField label="Papel" className="text-base sm:text-sm" {...register('role')}>
            <option value="operator">Operador</option>
            <option value="admin">Admin</option>
            {canInviteOwner ? <option value="owner">Proprietário</option> : null}
          </SelectField>
          {inviteError ? (
            <p role="alert" className="text-sm text-bad">
              {inviteError}
            </p>
          ) : null}
        </form>
      )}
    </Sheet>
  )
}

function SharePanel({ orgName, invite }: { orgName: string; invite: SharedInvite }) {
  const [copied, setCopied] = useState(false)
  const message = inviteMessage(orgName, invite.link)

  async function copy() {
    await navigator.clipboard.writeText(invite.link)
    setCopied(true)
  }

  const linkClass =
    'inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-[10px] px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark'

  return (
    <div className="flex flex-col gap-4 text-sm">
      <p className="text-muted">
        Convite para <strong className="text-ink">{invite.email}</strong>, válido por 72 horas.
        Envie o link para a pessoa — ele aparece só agora.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <a
          href={whatsappShareUrl(message)}
          target="_blank"
          rel="noreferrer"
          className={`${linkClass} bg-mint text-ink hover:bg-[#5cedc3]`}
        >
          <Icon name="message" size={16} />
          Enviar pelo WhatsApp
        </a>
        <a
          href={emailShareUrl(invite.email, orgName, message)}
          className={`${linkClass} border border-line-soft bg-white text-ink hover:bg-subtle`}
        >
          <Icon name="mail" size={16} />
          Enviar por e-mail
        </a>
      </div>
      <div className="flex items-center gap-2 rounded-xl bg-ice p-3">
        <span className="min-w-0 flex-1 truncate text-ink">{invite.link}</span>
        <Button variant="secondary" size="sm" onClick={() => void copy()}>
          <Icon name={copied ? 'check' : 'copy'} size={14} />
          {copied ? 'Copiado' : 'Copiar link'}
        </Button>
      </div>
    </div>
  )
}
