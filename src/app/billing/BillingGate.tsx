import { type ReactNode, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '../../components/Button'
import { Icon } from '../../components/icons'
import { Sheet } from '../../components/ui/Sheet'
import { BillingError, syncBilling } from '../../lib/api/billing'
import { friendlyError } from '../../lib/errors'
import { billingDate, daysWord, planAmount } from '../../lib/billing/access'
import { money } from '../../lib/format'
import { useOrg } from '../../lib/org/OrgProvider'
import { supabase } from '../../lib/supabase/client'
import { DataExportList } from './DataExportList'
import { useBilling, usePortal } from './useBilling'

const INFO = 'border-mint-dark/25 bg-mint-tint text-ink'
const WARN = 'border-warn-line bg-warn-surface text-warn-ink'

/** Faixa no topo do app: teste grátis, cancelamento agendado ou pagamento recusado. */
export function BillingBanner() {
  const { org, access, canManage } = useBilling()
  const portal = usePortal(org?.id)
  if (!org || !access?.banner) return null
  if (access.banner !== 'past_due' && !canManage) return null

  let tone = INFO
  let text: string
  let action: ReactNode
  const manageLink = (
    <Link
      to="/settings?tab=billing"
      className="font-semibold whitespace-nowrap underline underline-offset-2"
    >
      Gerenciar assinatura
    </Link>
  )

  if (access.banner === 'trial') {
    const days = access.trialDaysLeft ?? 0
    if (org.cancel_at_period_end) {
      text = `Teste grátis até ${billingDate(org.trial_ends_at)}. A assinatura foi cancelada e nada será cobrado.`
    } else {
      const card = org.card_last4 ? ` no cartão final ${org.card_last4}` : ''
      text = `Teste grátis: ${days === 0 ? 'termina hoje' : `faltam ${daysWord(days)}`}. Em ${billingDate(org.trial_ends_at)} será cobrado ${money(planAmount(org))}${card}.`
    }
    action = manageLink
  } else if (access.banner === 'ending') {
    text = `Sua assinatura termina em ${billingDate(org.current_period_end)}. Depois disso, o Tera fica só para consulta.`
    action = manageLink
  } else {
    tone = WARN
    const days = access.graceDaysLeft ?? 0
    text = canManage
      ? `Não conseguimos cobrar seu cartão. Atualize para evitar o bloqueio${days > 0 ? ` (em ${daysWord(days)})` : ''}.`
      : 'Não conseguimos cobrar o cartão da assinatura. Avise o proprietário da empresa para evitar o bloqueio.'
    action = canManage ? (
      <button
        type="button"
        disabled={portal.busy}
        onClick={() => void portal.open()}
        className="font-semibold whitespace-nowrap underline underline-offset-2 disabled:opacity-60"
      >
        {portal.busy ? 'Abrindo…' : 'Atualizar cartão'}
      </button>
    ) : null
  }

  return (
    <div className={`border-b px-4 py-3 sm:px-8 ${tone}`}>
      <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="min-w-0 flex-1">{text}</span>
        {action}
      </div>
      {portal.error ? <p className="mt-2 text-[13px] text-danger">{portal.error}</p> : null}
    </div>
  )
}

const BLOCKED_COPY: Record<string, { title: string; text: string }> = {
  none: {
    title: 'Escolha seu plano para começar',
    text: '7 dias grátis. Cobrança automática depois. Cancele quando quiser.',
  },
  canceled: {
    title: 'Sua assinatura foi cancelada',
    text: 'Seus dados continuam aqui. Assine de novo para voltar a criar e editar.',
  },
  past_due: {
    title: 'Sua assinatura está suspensa',
    text: 'Não conseguimos cobrar seu cartão. Atualize o cartão para voltar a usar o Tera.',
  },
  unpaid: {
    title: 'Sua assinatura está suspensa',
    text: 'Não conseguimos cobrar seu cartão. Atualize o cartão para voltar a usar o Tera.',
  },
  incomplete: {
    title: 'O pagamento não foi concluído',
    text: 'Finalize a assinatura para começar a usar o Tera.',
  },
}

/**
 * Painel de bloqueio: sem assinatura ativa, o app fica só para consulta por trás dele (o banco
 * recusa gravações com HTTP 402). Não fecha com Esc nem clicando fora; deixa assinar, exportar
 * os dados, trocar de empresa ou sair.
 */
export function BlockedModal() {
  const navigate = useNavigate()
  const { memberships, setActiveOrgId, refetch } = useOrg()
  const { org, access, canManage } = useBilling()
  const portal = usePortal(org?.id)
  const [exporting, setExporting] = useState(false)
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState<string | null>(null)

  // Quem pagou e fechou a aba antes da confirmação cai aqui: dá para conferir no Stripe na hora,
  // sem depender do webhook ter chegado.
  async function checkNow(organizationId: string) {
    setChecking(true)
    setCheckError(null)
    try {
      await syncBilling(organizationId)
      await refetch()
    } catch (err) {
      setCheckError(
        err instanceof BillingError
          ? err.message
          : friendlyError(err, 'Não foi possível conferir a assinatura agora.'),
      )
    } finally {
      setChecking(false)
    }
  }

  const blocked = !!org && !!access && !access.allowed
  if (!blocked) return null

  const status = org.subscription_status
  const copy = BLOCKED_COPY[status] ?? BLOCKED_COPY.none
  const fixCard = (status === 'past_due' || status === 'unpaid') && !!org.stripe_customer_id
  const others = memberships.filter((m) => m.organizationId !== org.id)

  return (
    <Sheet open onClose={() => {}} dismissible={false} placement="center" fit title={copy.title}>
      <span
        aria-hidden="true"
        className="mb-4 flex size-11 items-center justify-center rounded-xl bg-mint-soft text-link"
      >
        <Icon name="lock" size={22} />
      </span>
      <p className="text-sm text-muted">{org.name}</p>
      <p className="mt-3 text-sm text-ink">
        {canManage ? copy.text : 'Peça ao proprietário da empresa para regularizar a assinatura.'}
      </p>
      <p className="mt-2 text-[13px] text-muted">
        Enquanto isso, você pode consultar e exportar seus dados.
      </p>

      <div className="mt-5 flex flex-col gap-2">
        {canManage ? (
          fixCard ? (
            <Button size="lg" disabled={portal.busy} onClick={() => void portal.open()}>
              {portal.busy ? 'Abrindo…' : 'Atualizar cartão'}
            </Button>
          ) : (
            <Button size="lg" onClick={() => void navigate('/billing')}>
              Assinar
            </Button>
          )
        ) : null}
        {canManage && org.stripe_customer_id ? (
          <Button
            size="lg"
            variant="secondary"
            disabled={checking}
            onClick={() => void checkNow(org.id)}
          >
            {checking ? 'Conferindo…' : 'Já paguei, verificar'}
          </Button>
        ) : null}
        <Button
          size="lg"
          variant="secondary"
          aria-expanded={exporting}
          onClick={() => setExporting((v) => !v)}
        >
          <Icon name="download" size={18} />
          Exportar meus dados
        </Button>
        {portal.error ? <p className="text-[13px] text-danger">{portal.error}</p> : null}
        {checkError ? <p className="text-[13px] text-danger">{checkError}</p> : null}
      </div>

      {exporting ? (
        <div className="mt-4">
          <DataExportList organizationId={org.id} canManage={canManage} />
        </div>
      ) : null}

      {others.length > 0 ? (
        <div className="mt-5 border-t border-divider pt-4">
          <p className="mb-2 text-[13px] font-semibold text-muted">Trocar de empresa</p>
          <div className="flex flex-wrap gap-2">
            {others.map((m) => (
              <Button
                key={m.organizationId}
                size="sm"
                variant="secondary"
                onClick={() => setActiveOrgId(m.organizationId)}
              >
                {m.organization.name}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-5 flex justify-center">
        <Button variant="plain" size="sm" onClick={() => void supabase.auth.signOut()}>
          <Icon name="logout" size={16} />
          Sair da conta
        </Button>
      </div>
    </Sheet>
  )
}
