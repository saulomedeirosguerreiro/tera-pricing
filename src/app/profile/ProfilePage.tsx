import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Icon, type IconName } from '../../components/icons'
import { Badge, type BadgeTone } from '../../components/ui/Badge'
import { Card, CardHeader } from '../../components/ui/Card'
import { useConfirm } from '../../components/ui/ConfirmDialog'
import { PageBody, PageHeader } from '../../components/ui/PageHeader'
import { canSeeCosts, displayNameFromEmail, ROLE_LABEL } from '../../components/layout/nav'
import { getBillingStatus } from '../../lib/api/billing'
import { billingDate, PLANS, STATUS_LABEL } from '../../lib/billing/access'
import { useAuth } from '../../lib/auth/AuthProvider'
import { money } from '../../lib/format'
import { useOrg } from '../../lib/org/OrgProvider'
import { supabase } from '../../lib/supabase/client'
import { SUPPORT_LABEL, supportWhatsappUrl } from '../../lib/support'
import { setSupportHidden, useSupportHidden } from '../../lib/supportPreference'
import { initials } from '../../lib/text'
import { useTour } from '../../lib/tour/tourContext'
import { usePortal } from '../billing/useBilling'

const ROW =
  'flex min-h-14 w-full items-center gap-3 border-t border-divider px-4 text-left text-[15px] text-ink first:border-t-0 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-mint-dark'

const STATUS_TONE: Record<string, BadgeTone> = {
  trialing: 'mint',
  active: 'green',
  past_due: 'orange',
  unpaid: 'red',
  canceled: 'gray',
  incomplete: 'orange',
  none: 'gray',
}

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
    <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-0.5 border-t border-divider px-4 py-3 text-sm first:border-t-0">
      <span className="text-muted">{label}</span>
      <span className="font-medium break-all text-ink">{value}</span>
    </div>
  )
}

/** Perfil de quem está logado: identidade, assinatura, acesso, ajuda e encerramento. */
export default function ProfilePage() {
  const { session } = useAuth()
  const { activeMembership } = useOrg()
  const confirm = useConfirm()
  const supportHidden = useSupportHidden()
  const tour = useTour()
  const email = session?.user.email ?? ''
  const userName = displayNameFromEmail(email)
  const role = activeMembership?.role
  const orgId = activeMembership?.organization.id
  const orgName = activeMembership?.organization.name ?? ''
  const manager = canSeeCosts(role)

  const portal = usePortal(orgId)
  const billing = useQuery({
    queryKey: ['billing', orgId],
    queryFn: () => getBillingStatus(orgId!),
    enabled: !!orgId && manager,
  })
  const s = billing.data
  const plan = s?.plan_interval ? PLANS[s.plan_interval] : null
  // O valor cobrado vem do espelho do Stripe; a constante só vale enquanto não há assinatura.
  const planAmount = s?.plan_amount != null ? s.plan_amount / 100 : plan?.amount
  const canCancel = !!s && ['trialing', 'active'].includes(s.status) && !s.cancel_at_period_end
  // No teste grátis o acesso vai até o fim do teste; depois, até o fim do período pago.
  const endsAt = s?.status === 'trialing' ? s.trial_ends_at : s?.current_period_end

  async function cancelSubscription() {
    const ok = await confirm({
      title: 'Cancelar a assinatura?',
      body: `Você continua com acesso${endsAt ? ` até ${billingDate(endsAt)}` : ' até o fim do período já pago'} e não há nova cobrança. Depois disso o Tera fica só para consulta, e assinar de novo não dá outro teste grátis: a cobrança é na hora. Vamos abrir o Stripe para você confirmar.`,
      confirmLabel: 'Cancelar assinatura',
      cancelLabel: 'Manter assinatura',
      danger: true,
    })
    if (!ok) return
    await portal.open('cancel')
  }

  async function requestDeletion() {
    const ok = await confirm({
      title: 'Pedir a exclusão da conta?',
      body: 'Vamos abrir o WhatsApp do atendimento com o pedido já escrito. A exclusão apaga a empresa, todos os dados e a sua conta de acesso, e não tem volta. Exporte o que precisar guardar antes de confirmar com a gente.',
      confirmLabel: 'Abrir o WhatsApp',
      danger: true,
    })
    if (!ok) return
    const message = `Olá! Quero excluir minha conta do Tera Pricing.\n\nE-mail: ${email}\nEmpresa: ${orgName}\n\nEstou ciente de que a empresa, todos os dados e a conta de acesso serão apagados, e que isso não tem volta.`
    window.open(supportWhatsappUrl(message), '_blank', 'noopener')
  }

  return (
    <PageBody width="max-w-[720px]">
      <PageHeader title="Meu perfil" subtitle="Sua conta, assinatura e canais de ajuda" />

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
                {orgName ? ` · ${orgName}` : ''}
              </p>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-line-soft">
            <Field label="E-mail" value={email} />
            <Field label="Papel na empresa" value={role ? ROLE_LABEL[role] : '—'} />
            <Field label="Empresa ativa" value={orgName || '—'} />
          </div>
          <p className="mt-3 text-[13px] text-muted">
            O nome exibido vem do seu e-mail. Para mudar o e-mail ou sair da empresa, fale com o
            atendimento.
          </p>
        </Card>

        {manager && s ? (
          <Card className="p-5">
            <CardHeader
              title="Assinatura"
              subtitle={plan ? `Plano ${plan.label} · ${money(planAmount)}${plan.per}` : undefined}
              action={
                <Badge tone={s.exempt ? 'green' : (STATUS_TONE[s.status] ?? 'gray')}>
                  {s.exempt ? 'Liberada' : (STATUS_LABEL[s.status] ?? s.status)}
                </Badge>
              }
            />
            <div className="overflow-hidden rounded-xl border border-line-soft">
              {s.cancel_at_period_end ? (
                <Field
                  label="Cancelamento"
                  value={endsAt ? `acesso até ${billingDate(endsAt)}` : 'agendado'}
                />
              ) : s.next_charge_at ? (
                <Field
                  label="Próxima cobrança"
                  value={`${billingDate(s.next_charge_at)}${s.next_charge_amount ? ` · ${money(s.next_charge_amount)}` : ''}`}
                />
              ) : null}
              <Link to="/settings?tab=billing" className={ROW}>
                <RowIcon name="wallet" />
                <span className="flex-1 font-semibold">Ver detalhes e faturas</span>
                <Icon name="chevronRight" size={16} className="text-dash" />
              </Link>
            </div>
            {!s.exempt ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {s.has_customer ? (
                  <button
                    type="button"
                    disabled={portal.busy}
                    onClick={() => void portal.open()}
                    className="inline-flex h-10 items-center rounded-[10px] border border-line-soft bg-white px-4 text-sm font-medium text-ink hover:border-dash hover:bg-subtle disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-mint-dark"
                  >
                    {portal.busy ? 'Abrindo…' : 'Gerenciar assinatura'}
                  </button>
                ) : null}
                {canCancel ? (
                  <button
                    type="button"
                    disabled={portal.busy}
                    onClick={() => void cancelSubscription()}
                    className="inline-flex h-10 items-center rounded-[10px] border border-bad-line bg-white px-4 text-sm font-semibold text-danger hover:bg-bad-surface disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-mint-dark"
                  >
                    Cancelar assinatura
                  </button>
                ) : null}
              </div>
            ) : null}
            {portal.error ? <p className="mt-2 text-[13px] text-danger">{portal.error}</p> : null}
          </Card>
        ) : null}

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
              <Icon name="arrowRight" size={16} className="text-dash" />
            </a>
            <button type="button" onClick={tour.start} className={ROW}>
              <RowIcon name="compass" />
              <span className="flex-1 font-semibold">
                Refazer tour guiado
                <span className="block text-[13px] font-normal text-muted">
                  Um passeio de 1 minuto pelas telas do Tera
                </span>
              </span>
              <Icon name="chevronRight" size={16} className="text-dash" />
            </button>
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

        {manager ? (
          <section
            aria-labelledby="encerrar-conta"
            className="rounded-[14px] border border-bad-line bg-bad-surface p-5"
          >
            <h2 id="encerrar-conta" className="text-[15px] font-semibold text-danger">
              Encerrar conta
            </h2>
            <p className="mt-1.5 text-sm text-ink">
              Apaga a empresa, todos os orçamentos, clientes e lançamentos, e a sua conta de acesso.
              A assinatura é cancelada junto. Não tem volta.
            </p>
            <p className="mt-2 text-[13px] text-muted">
              Exporte seus dados antes, em Configurações › Assinatura › Exportar meus dados.
            </p>
            <button
              type="button"
              onClick={() => void requestDeletion()}
              className="mt-4 inline-flex h-10 items-center gap-2 rounded-[10px] border border-bad-line bg-white px-4 text-sm font-semibold text-danger hover:bg-[#fbe9e9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
            >
              <Icon name="trash" size={16} strokeWidth={2} />
              Pedir exclusão da conta
            </button>
          </section>
        ) : null}
      </div>
    </PageBody>
  )
}
