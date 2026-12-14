import { type ReactNode, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '../../components/Button'
import { Icon } from '../../components/icons'
import { Sheet } from '../../components/ui/Sheet'
import {
  billingDate,
  daysWord,
  type Interval,
  planAmount,
  PLAN_FEATURES,
  PLANS,
  TRIAL_DAYS,
} from '../../lib/billing/access'
import { money } from '../../lib/format'
import { useOrg } from '../../lib/org/OrgProvider'
import { supabase } from '../../lib/supabase/client'
import { DataExportList } from './DataExportList'
import { useBilling, useBillingSync, usePortal } from './useBilling'
import { track } from '../../lib/analytics/ga'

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

/**
 * Cada situação tem um motivo (o que aconteceu) e uma promessa (o que a pessoa ganha ao
 * resolver). O título fala do ganho; o motivo fica num selo discreto.
 */
const BLOCKED_COPY: Record<string, { title: string; reason: string; cta: string }> = {
  none: {
    title: 'Comece a precificar com o Tera',
    reason: 'Sem assinatura',
    cta: 'Assinar agora',
  },
  canceled: {
    title: 'Volte a criar e editar no Tera',
    reason: 'Assinatura cancelada',
    cta: 'Assinar de novo',
  },
  past_due: {
    title: 'Atualize o cartão e siga de onde parou',
    reason: 'Pagamento recusado',
    cta: 'Atualizar cartão',
  },
  unpaid: {
    title: 'Atualize o cartão e siga de onde parou',
    reason: 'Pagamento recusado',
    cta: 'Atualizar cartão',
  },
  incomplete: {
    title: 'Falta concluir o pagamento',
    reason: 'Pagamento não concluído',
    cta: 'Concluir pagamento',
  },
}

/**
 * Painel de bloqueio: sem assinatura ativa, o app fica só para consulta por trás dele (o banco
 * recusa gravações com HTTP 402). Não fecha com Esc nem clicando fora; deixa assinar, exportar
 * os dados, trocar de empresa ou sair.
 */
export function BlockedModal() {
  const navigate = useNavigate()
  const { memberships, setActiveOrgId } = useOrg()
  const { org, access, canManage } = useBilling()
  const portal = usePortal(org?.id)
  const [exporting, setExporting] = useState(false)
  // Quem pagou e fechou a aba antes da confirmação cai aqui: dá para conferir no Stripe na hora,
  // sem depender do webhook ter chegado.
  const { sync: checkNow, syncing: checking, error: checkError } = useBillingSync(org?.id)

  const blocked = !!org && !!access && !access.allowed
  const blockedStatus = blocked ? (org.subscription_status ?? 'none') : null
  useEffect(() => {
    if (blockedStatus) track('paywall_shown', { reason: blockedStatus })
  }, [blockedStatus])
  if (!blocked) return null

  const status = org.subscription_status
  const copy = BLOCKED_COPY[status] ?? BLOCKED_COPY.none
  const fixCard = (status === 'past_due' || status === 'unpaid') && !!org.stripe_customer_id
  const others = memberships.filter((m) => m.organizationId !== org.id)
  const trial = !org.had_trial
  const amount = planAmount(org)
  const per = PLANS[(org.plan_interval as Interval | null) ?? 'month'].per

  const cta = canManage ? (
    fixCard ? (
      <Button
        size="lg"
        className="w-full"
        disabled={portal.busy}
        onClick={() => void portal.open()}
      >
        {portal.busy ? 'Abrindo…' : copy.cta}
      </Button>
    ) : (
      <Button size="lg" className="w-full" onClick={() => void navigate('/billing')}>
        {trial ? `Começar ${TRIAL_DAYS} dias grátis` : copy.cta}
      </Button>
    )
  ) : null

  return (
    <Sheet
      open
      onClose={() => {}}
      dismissible={false}
      backdrop="strong"
      placement="center"
      fit
      title={canManage ? copy.title : 'Assinatura da empresa'}
      footer={
        canManage ? (
          <div className="flex flex-col gap-1.5">
            {cta}
            <p className="text-center text-[12px] text-muted">
              {trial
                ? `Hoje você paga ${money(0)}. Cancele antes do fim do teste, sem custo.`
                : 'Pagamento pelo Stripe. Cancele quando quiser, sem multa.'}
            </p>
          </div>
        ) : undefined
      }
    >
      <div className="flex items-center justify-between gap-3">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold ${
            fixCard ? 'bg-warn-surface text-warn-ink' : 'bg-subtle text-muted'
          }`}
        >
          <Icon name={fixCard ? 'alert' : 'lock'} size={13} strokeWidth={2.4} />
          {copy.reason}
        </span>
        <span className="min-w-0 truncate text-[13px] text-muted">{org.name}</span>
      </div>

      {canManage ? (
        <>
          <div className="mt-4 rounded-2xl border border-line-soft bg-mint-tint p-4">
            <p className="flex items-baseline gap-1.5">
              <span className="font-display text-[32px] leading-[1.1] font-bold text-ink">
                {money(amount)}
              </span>
              <span className="text-sm text-muted">{per}</span>
              {trial ? (
                <span className="ml-auto rounded-full bg-mint-soft px-2.5 py-1 text-[12px] font-semibold text-link-hover">
                  {TRIAL_DAYS} dias grátis
                </span>
              ) : null}
            </p>
            <ul className="mt-3 flex flex-col gap-1.5">
              {PLAN_FEATURES.slice(0, 4).map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-[13px] text-ink">
                  <Icon
                    name="check"
                    size={16}
                    strokeWidth={2.6}
                    className="mt-px shrink-0 text-link"
                  />
                  {feature}
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-3 flex items-start gap-2 text-[13px] text-muted">
            <Icon name="shield" size={15} strokeWidth={2} className="mt-px shrink-0 text-link" />
            Seus produtos, clientes e orçamentos continuam aqui. Nada foi apagado — o acesso de
            leitura e a exportação seguem liberados.
          </p>
        </>
      ) : (
        <p className="mt-4 text-sm text-ink">
          Peça ao proprietário da empresa para regularizar a assinatura. Enquanto isso, você pode
          consultar e exportar seus dados.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-divider pt-4 text-[13px]">
        {canManage && org.stripe_customer_id ? (
          <button
            type="button"
            disabled={checking}
            onClick={() => void checkNow()}
            className="font-semibold text-link hover:text-link-hover disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-mint-dark"
          >
            {checking ? 'Conferindo…' : 'Já paguei, verificar'}
          </button>
        ) : null}
        <button
          type="button"
          aria-expanded={exporting}
          onClick={() => setExporting((v) => !v)}
          className="font-semibold text-link hover:text-link-hover focus-visible:outline-2 focus-visible:outline-mint-dark"
        >
          Exportar meus dados
        </button>
        {/* Sem isto, quem está bloqueado só chega às faturas e ao cartão abrindo um novo plano. */}
        {canManage && !fixCard && org.stripe_customer_id ? (
          <button
            type="button"
            disabled={portal.busy}
            onClick={() => void portal.open()}
            className="font-semibold text-link hover:text-link-hover disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-mint-dark"
          >
            {portal.busy ? 'Abrindo…' : 'Gerenciar assinatura'}
          </button>
        ) : null}
        {/* Sair é a saída de quem não vai assinar agora: fica visível, não escondida em cinza. */}
        <button
          type="button"
          onClick={() => void supabase.auth.signOut()}
          className="ml-auto rounded-lg border border-line-soft px-3 py-1.5 font-semibold text-ink hover:bg-ice focus-visible:outline-2 focus-visible:outline-mint-dark"
        >
          Sair da conta
        </button>
      </div>
      {portal.error ? <p className="mt-2 text-[13px] text-danger">{portal.error}</p> : null}
      {checkError ? <p className="mt-2 text-[13px] text-danger">{checkError}</p> : null}

      {exporting ? (
        <div className="mt-4">
          <DataExportList organizationId={org.id} canManage={canManage} />
        </div>
      ) : null}

      {others.length > 0 ? (
        <div className="mt-4 border-t border-divider pt-4">
          <p className="mb-2 text-[13px] text-muted">Trocar de empresa</p>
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
    </Sheet>
  )
}
