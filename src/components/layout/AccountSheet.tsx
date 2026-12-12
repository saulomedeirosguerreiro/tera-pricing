import { Link } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'
import { useOrg } from '../../lib/org/OrgProvider'
import { supabase } from '../../lib/supabase/client'
import { SUPPORT_LABEL, supportWhatsappUrl } from '../../lib/support'
import { initials } from '../../lib/text'
import { Icon, type IconName } from '../icons'
import { Sheet } from '../ui/Sheet'
import { displayNameFromEmail, ROLE_LABEL } from './nav'

const ROW =
  'flex min-h-12 w-full items-center gap-3 border-t border-divider px-4 text-left text-[15px] text-ink first:border-t-0 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-mint-dark'

function RowIcon({ name }: { name: IconName }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-mint-soft text-link"
    >
      <Icon name={name} size={18} />
    </span>
  )
}

function Group({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line-soft bg-white">{children}</div>
  )
}

/**
 * Menu da conta, aberto pelo card da empresa: diz quem está logado, troca de empresa e reúne
 * perfil, senha, documentos, atendimento e a saída.
 */
export function AccountSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { session } = useAuth()
  const { memberships, activeMembership, setActiveOrgId } = useOrg()
  const email = session?.user.email ?? ''
  const userName = displayNameFromEmail(email)
  const role = activeMembership?.role
  const org = activeMembership?.organization
  const others = memberships.filter((m) => m.organizationId !== org?.id)

  return (
    <Sheet open={open} onClose={onClose} title="Sua conta" placement="center" fit>
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-mint text-sm font-bold text-ink"
          >
            {initials(userName)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold text-ink">{userName}</p>
            <p className="truncate text-[13px] text-muted">{email}</p>
          </div>
        </div>

        {org ? (
          <div className="rounded-2xl border border-line-soft bg-subtle px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">Empresa</p>
            <p className="mt-0.5 truncate text-[15px] font-semibold text-ink">{org.name}</p>
            <p className="text-[13px] text-muted">{role ? ROLE_LABEL[role] : ''}</p>
            {others.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {others.map((m) => (
                  <button
                    key={m.organizationId}
                    type="button"
                    onClick={() => {
                      setActiveOrgId(m.organizationId)
                      onClose()
                    }}
                    className="inline-flex h-9 items-center rounded-lg border border-line-soft bg-white px-3 text-[13px] font-medium text-ink hover:border-dash hover:bg-subtle focus-visible:outline-2 focus-visible:outline-mint-dark"
                  >
                    Trocar para {m.organization.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <Group>
          <Link to="/perfil" onClick={onClose} className={ROW}>
            <RowIcon name="badge" />
            <span className="flex-1 font-semibold">Meu perfil</span>
            <Icon name="chevronRight" size={16} className="text-dash" />
          </Link>
          <Link to="/reset-password" onClick={onClose} className={ROW}>
            <RowIcon name="key" />
            <span className="flex-1 font-semibold">Alterar senha</span>
            <Icon name="chevronRight" size={16} className="text-dash" />
          </Link>
        </Group>

        <Group>
          <a
            href={supportWhatsappUrl('Olá! Preciso de ajuda com o tera.')}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className={ROW}
          >
            <RowIcon name="message" />
            <span className="flex-1 font-semibold">
              Falar com o atendimento
              <span className="block text-[13px] font-normal text-muted">
                WhatsApp {SUPPORT_LABEL}
              </span>
            </span>
          </a>
          <Link to="/termos" onClick={onClose} className={ROW}>
            <RowIcon name="file" />
            <span className="flex-1 font-semibold">Termos de uso</span>
            <Icon name="chevronRight" size={16} className="text-dash" />
          </Link>
          <Link to="/privacidade" onClick={onClose} className={ROW}>
            <RowIcon name="shield" />
            <span className="flex-1 font-semibold">Política de privacidade</span>
            <Icon name="chevronRight" size={16} className="text-dash" />
          </Link>
        </Group>

        <Group>
          <button
            type="button"
            onClick={() => void supabase.auth.signOut()}
            className={`${ROW} font-semibold text-danger`}
          >
            <Icon name="logout" size={20} className="shrink-0" />
            Sair da conta
          </button>
        </Group>
      </div>
    </Sheet>
  )
}
