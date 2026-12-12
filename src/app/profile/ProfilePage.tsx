import { Link } from 'react-router'
import { Icon, type IconName } from '../../components/icons'
import { Card, CardHeader } from '../../components/ui/Card'
import { PageBody, PageHeader } from '../../components/ui/PageHeader'
import { displayNameFromEmail, ROLE_LABEL } from '../../components/layout/nav'
import { useAuth } from '../../lib/auth/AuthProvider'
import { useOrg } from '../../lib/org/OrgProvider'
import { supabase } from '../../lib/supabase/client'
import { SUPPORT_LABEL, supportWhatsappUrl } from '../../lib/support'
import { setSupportHidden, useSupportHidden } from '../../lib/supportPreference'
import { initials } from '../../lib/text'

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

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 border-t border-divider px-4 py-3 text-sm first:border-t-0">
      <span className="text-muted">{label}</span>
      <span className="font-medium break-all text-ink">{value}</span>
    </div>
  )
}

/** Perfil de quem está logado: dados da conta, acesso e canais de ajuda. */
export default function ProfilePage() {
  const { session } = useAuth()
  const { activeMembership } = useOrg()
  const email = session?.user.email ?? ''
  const userName = displayNameFromEmail(email)
  const role = activeMembership?.role
  const supportHidden = useSupportHidden()

  return (
    <PageBody width="max-w-[720px]">
      <PageHeader title="Meu perfil" subtitle="Seus dados de acesso e canais de ajuda" />

      <div className="flex flex-col gap-5">
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-mint text-sm font-bold text-ink"
            >
              {initials(userName)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold text-ink">{userName}</p>
              <p className="truncate text-[13px] text-muted">
                {role ? ROLE_LABEL[role] : ''}
                {activeMembership ? ` · ${activeMembership.organization.name}` : ''}
              </p>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-line-soft">
            <Field label="E-mail" value={email} />
            <Field label="Papel na empresa" value={role ? ROLE_LABEL[role] : '—'} />
            <Field label="Empresa ativa" value={activeMembership?.organization.name ?? '—'} />
          </div>
          <p className="mt-3 text-[13px] text-muted">
            O nome exibido vem do seu e-mail. Para mudar o e-mail ou sair da empresa, fale com o
            atendimento.
          </p>
        </Card>

        <Card className="p-5">
          <CardHeader title="Acesso" subtitle="Senha e sessão" />
          <div className="overflow-hidden rounded-xl border border-line-soft">
            <Link to="/reset-password" className={ROW}>
              <RowIcon name="key" />
              <span className="flex-1 font-semibold">Alterar senha</span>
              <Icon name="chevronRight" size={16} className="text-dash" />
            </Link>
            <button
              type="button"
              onClick={() => void supabase.auth.signOut()}
              className={`${ROW} font-semibold text-danger`}
            >
              <Icon name="logout" size={20} className="shrink-0" />
              Sair da conta
            </button>
          </div>
        </Card>

        <Card className="p-5">
          <CardHeader title="Ajuda e documentos" subtitle="Atendimento e termos do serviço" />
          <div className="overflow-hidden rounded-xl border border-line-soft">
            <a
              href={supportWhatsappUrl()}
              target="_blank"
              rel="noopener noreferrer"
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
            <Link to="/termos" className={ROW}>
              <RowIcon name="file" />
              <span className="flex-1 font-semibold">Termos de uso</span>
              <Icon name="chevronRight" size={16} className="text-dash" />
            </Link>
            <Link to="/privacidade" className={ROW}>
              <RowIcon name="shield" />
              <span className="flex-1 font-semibold">Política de privacidade</span>
              <Icon name="chevronRight" size={16} className="text-dash" />
            </Link>
            <div className={ROW}>
              <RowIcon name="eye" />
              <span className="flex-1 font-semibold">
                Botão de atendimento
                <span className="block text-[13px] font-normal text-muted">
                  {supportHidden
                    ? 'Está oculto nas telas do sistema.'
                    : 'Aparece no canto de todas as telas.'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setSupportHidden(!supportHidden)}
                aria-pressed={!supportHidden}
                className="inline-flex h-9 shrink-0 items-center rounded-lg border border-line-soft bg-white px-3 text-[13px] font-semibold text-ink hover:border-dash hover:bg-subtle focus-visible:outline-2 focus-visible:outline-mint-dark"
              >
                {supportHidden ? 'Mostrar' : 'Ocultar'}
              </button>
            </div>
          </div>
        </Card>
      </div>
    </PageBody>
  )
}
