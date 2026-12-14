import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { publicAssetUrl } from '../../lib/api/organizations'
import { useAuth } from '../../lib/auth/AuthProvider'
import { useOrg } from '../../lib/org/OrgProvider'
import { supabase } from '../../lib/supabase/client'
import { SUPPORT_LABEL, supportWhatsappUrl } from '../../lib/support'
import { initials } from '../../lib/text'
import { useTour } from '../../lib/tour/tourContext'
import { Icon, type IconName } from '../icons'
import { Sheet } from '../ui/Sheet'
import { displayNameFromEmail, ROLE_LABEL } from './nav'

const ROW =
  'flex min-h-14 w-full items-center gap-3 border-t border-divider px-4 text-left text-[15px] text-ink first:border-t-0 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-mint-dark'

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

/** Grupo de linhas com título, no mesmo padrão do menu de Configurações. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = `conta-${title.replace(/\s/g, '-').toLowerCase()}`
  return (
    <section aria-labelledby={id}>
      <h3
        id={id}
        className="mb-2 px-1 text-[13px] font-semibold tracking-wider text-muted uppercase"
      >
        {title}
      </h3>
      <div className="overflow-hidden rounded-2xl border border-line-soft bg-white">{children}</div>
    </section>
  )
}

/**
 * Menu da conta, aberto pelo card da empresa: diz quem está logado, troca de empresa e reúne
 * perfil, senha, documentos, atendimento e a saída.
 */
export function AccountSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { session } = useAuth()
  const { memberships, activeMembership, setActiveOrgId } = useOrg()
  const [switching, setSwitching] = useState(false)
  const tour = useTour()
  const email = session?.user.email ?? ''
  const userName = displayNameFromEmail(email)
  const role = activeMembership?.role
  const org = activeMembership?.organization
  const others = memberships.filter((m) => m.organizationId !== org?.id)

  return (
    <Sheet open={open} onClose={onClose} title="Sua conta" placement="center" fit>
      <div className="flex flex-col gap-6">
        <div className="overflow-hidden rounded-2xl border border-line-soft bg-white">
          <div className="flex items-center gap-3 px-4 py-3.5">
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
            <div className="border-t border-divider bg-subtle px-4 py-3">
              <div className="flex items-center gap-3">
                {org.logo_path ? (
                  <img
                    src={publicAssetUrl(org.logo_path)}
                    alt=""
                    className="h-9 w-9 shrink-0 rounded-[10px] border border-line-soft bg-white object-contain"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-ink text-[11px] font-bold text-white"
                  >
                    {initials(org.name)}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                    Empresa
                  </p>
                  <p className="truncate text-sm font-semibold text-ink">{org.name}</p>
                  <p className="truncate text-[13px] text-muted">{role ? ROLE_LABEL[role] : ''}</p>
                </div>
                {others.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSwitching((v) => !v)}
                    aria-expanded={switching}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line-soft bg-white px-3 text-[13px] font-semibold text-ink hover:border-dash focus-visible:outline-2 focus-visible:outline-mint-dark"
                  >
                    Trocar
                    <Icon name="chevronsUpDown" size={14} strokeWidth={2} />
                  </button>
                ) : null}
              </div>

              {switching ? (
                <ul className="mt-3 flex flex-col gap-1.5">
                  {others.map((m) => (
                    <li key={m.organizationId}>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveOrgId(m.organizationId)
                          onClose()
                        }}
                        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-line-soft bg-white px-3 text-left text-sm font-medium text-ink hover:border-dash hover:bg-subtle focus-visible:outline-2 focus-visible:outline-mint-dark"
                      >
                        <span
                          aria-hidden="true"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-ink text-[10px] font-bold text-white"
                        >
                          {initials(m.organization.name)}
                        </span>
                        <span className="flex-1 truncate">{m.organization.name}</span>
                        <Icon name="arrowRight" size={16} className="text-dash" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>

        <Section title="Conta">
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
        </Section>

        <Section title="Ajuda e documentos">
          <a
            href={supportWhatsappUrl()}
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
            <Icon name="arrowRight" size={16} className="text-dash" />
          </a>
          <button
            type="button"
            onClick={() => {
              onClose()
              tour.start()
            }}
            className={ROW}
          >
            <RowIcon name="compass" />
            <span className="flex-1 font-semibold">Refazer tour guiado</span>
            <Icon name="chevronRight" size={16} className="text-dash" />
          </button>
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
        </Section>

        <button
          type="button"
          onClick={() => void supabase.auth.signOut()}
          className="flex min-h-12 items-center justify-center gap-2.5 rounded-2xl border border-bad-line bg-bad-surface text-[15px] font-semibold text-danger transition-colors hover:bg-[#fbe9e9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
        >
          <Icon name="logout" size={18} strokeWidth={2} />
          Sair da conta
        </button>
      </div>
    </Sheet>
  )
}
