import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Button } from '../../components/Button'
import { Icon, TeraLogo } from '../../components/icons'
import { LoadingScreen } from '../../components/LoadingScreen'
import { canSeeCosts } from '../../components/layout/nav'
import { Card } from '../../components/ui/Card'
import { Segmented } from '../../components/ui/Segmented'
import { BillingError, getBillingStatus, goTo, startCheckout } from '../../lib/api/billing'
import { type Interval, PLAN_FEATURES, PLANS, TRIAL_DAYS } from '../../lib/billing/access'
import { friendlyError } from '../../lib/errors'
import { money } from '../../lib/format'
import { useOrg } from '../../lib/org/OrgProvider'
import { supabase } from '../../lib/supabase/client'
import { supportWhatsappUrl } from '../../lib/support'
import { useBillingSync, usePortal } from './useBilling'
import { DataExportList } from './DataExportList'
import { track } from '../../lib/analytics/ga'

const POLL_MS = 2000
/** Depois disso, paramos de esperar o webhook e perguntamos ao Stripe. */
const SYNC_AFTER_MS = 6000
const POLL_FOR_MS = 60_000

/** Quanto se economiza no anual frente a 12 mensalidades (≈ 33%). */
const YEARLY_SAVING = Math.round((1 - PLANS.year.amount / (PLANS.month.amount * 12)) * 100)

/** Tela de planos: assinatura com 7 dias grátis (cartão obrigatório) e a volta do Checkout. */
export default function BillingPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const { activeMembership, refetch } = useOrg()
  const org = activeMembership?.organization
  const canManage = canSeeCosts(activeMembership?.role)
  const [interval, setPlanInterval] = useState<Interval>('month')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [startedAt] = useState(() => Date.now())
  const portal = usePortal(org?.id)
  const returning = params.get('checkout') === 'ok'
  const logoWarning = (location.state as { logoWarning?: string } | null)?.logoWarning

  const status = useQuery({
    queryKey: ['billing', org?.id],
    queryFn: () => getBillingStatus(org!.id),
    enabled: !!org,
    // Na volta do Checkout, espera o webhook do Stripe confirmar a assinatura.
    refetchInterval: (query) =>
      returning && !query.state.data?.has_access && Date.now() - startedAt < POLL_FOR_MS
        ? POLL_MS
        : false,
  })

  const confirmed = returning && status.data?.has_access
  useEffect(() => {
    if (!confirmed || !status.data) return
    // Uma vez por volta do Checkout: recarregar a página não conta de novo.
    const key = `ga-purchase-${org?.id ?? ''}`
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, '1')
      const paidPlan = status.data.plan_interval ?? interval
      const trial = status.data.status === 'trialing'
      track('purchase', {
        plan: paidPlan,
        value: trial ? 0 : PLANS[paidPlan].amount,
        currency: 'BRL',
        trial,
      })
    }
  }, [confirmed, status.data, org?.id, interval])
  useEffect(() => {
    if (!confirmed) return
    void refetch().then(() => navigate('/', { replace: true }))
  }, [confirmed, refetch, navigate])

  const [syncTried, setSyncTried] = useState(false)
  const orgId = org?.id
  const waiting = returning && !status.data?.has_access && !!orgId
  // A conferência no Stripe é a mesma de Configurações › Assinatura e do painel de bloqueio.
  const { sync: checkNow, syncing, error: syncError } = useBillingSync(orgId)

  // Se o webhook demorar, perguntamos ao Stripe por conta própria, uma vez, sem a pessoa pedir.
  useEffect(() => {
    if (!waiting || syncTried) return
    const timer = setTimeout(() => {
      setSyncTried(true)
      void checkNow()
    }, SYNC_AFTER_MS)
    return () => clearTimeout(timer)
  }, [waiting, syncTried, checkNow])

  if (!org || status.isLoading) return <LoadingScreen />

  async function subscribe() {
    setBusy(true)
    setError(null)
    try {
      const url = await startCheckout(org!.id, interval)
      track('begin_checkout', { plan: interval, value: PLANS[interval].amount, currency: 'BRL' })
      goTo(url)
    } catch (err) {
      setError(
        err instanceof BillingError
          ? err.message
          : friendlyError(err, 'Não foi possível abrir o pagamento agora.'),
      )
      setBusy(false)
    }
  }

  const data = status.data
  const live = data && ['trialing', 'active'].includes(data.status)
  const fixCard = data && ['past_due', 'unpaid'].includes(data.status) && data.has_customer
  const trial = data?.trial_eligible ?? true
  const plan = PLANS[interval]
  // Empresa recém-criada: nunca teve assinatura, então não há o que consultar nem exportar.
  const firstTime =
    !!data &&
    !data.has_customer &&
    !['canceled', 'past_due', 'unpaid', 'incomplete'].includes(data.status)

  let body: React.ReactNode
  if (returning && !data?.has_access) {
    body = (
      <Card className="p-6 sm:p-8">
        {/* Mesmo indicador do LoadingBlock, no tamanho do título. */}
        <div className="flex items-center gap-3">
          <span
            className="h-6 w-6 shrink-0 animate-spin rounded-full border-[3px] border-line border-t-mint-dark"
            aria-hidden="true"
          />
          <h1 className="font-display text-2xl font-bold text-ink">Confirmando sua assinatura</h1>
        </div>
        <p className="mt-2 text-sm text-muted" role="status">
          {status.dataUpdatedAt - startedAt < POLL_FOR_MS
            ? 'Estamos recebendo a confirmação do Stripe. Isso leva poucos segundos.'
            : 'A confirmação está demorando mais que o normal. Se o pagamento foi feito, use o botão abaixo que conferimos direto no Stripe.'}
        </p>
        <Button
          variant="secondary"
          className="mt-4"
          disabled={syncing}
          onClick={() => void checkNow()}
        >
          {syncing ? 'Conferindo…' : 'Verificar agora'}
        </Button>
        {(error ?? syncError) ? (
          <p role="alert" className="mt-2 text-[13px] text-danger">
            {error ?? syncError}
          </p>
        ) : null}
      </Card>
    )
  } else if (data?.exempt || (live && !returning)) {
    body = (
      <Card className="p-6 sm:p-8">
        <h1 className="font-display text-2xl font-bold text-ink">
          {data?.exempt ? 'Sua empresa tem acesso liberado' : 'Sua assinatura está ativa'}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {data?.exempt
            ? 'Não é preciso assinar: o acesso ao Tera está liberado para esta empresa.'
            : 'Para trocar o cartão, mudar o plano ou cancelar, use Configurações › Assinatura.'}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button size="lg" onClick={() => void navigate('/')}>
            Ir para o painel
          </Button>
          {!data?.exempt && canManage ? (
            <Button
              size="lg"
              variant="secondary"
              onClick={() => void navigate('/settings?tab=billing')}
            >
              Ver assinatura
            </Button>
          ) : null}
        </div>
      </Card>
    )
  } else if (!canManage) {
    body = (
      <Card className="p-6 sm:p-8">
        <h1 className="font-display text-2xl font-bold text-ink">Assinatura da empresa</h1>
        <p className="mt-2 text-sm text-ink">
          Só o proprietário ou um admin pode assinar. Peça a ele para escolher o plano.
        </p>
        <p className="mt-4 mb-2 text-[13px] font-semibold text-muted">Exportar meus dados</p>
        <DataExportList organizationId={org.id} canManage={false} />
      </Card>
    )
  } else if (fixCard) {
    body = (
      <Card className="p-6 sm:p-8">
        <h1 className="font-display text-2xl font-bold text-ink">Atualize o cartão</h1>
        <p className="mt-2 text-sm text-ink">
          Não conseguimos cobrar o cartão da assinatura. Troque o cartão no portal de pagamento e o
          acesso volta assim que a cobrança for aprovada.
        </p>
        <Button
          size="lg"
          className="mt-6"
          disabled={portal.busy}
          onClick={() => void portal.open()}
        >
          {portal.busy ? 'Abrindo…' : 'Atualizar cartão'}
        </Button>
        {portal.error ? <p className="mt-2 text-[13px] text-danger">{portal.error}</p> : null}
      </Card>
    )
  } else {
    body = (
      <>
        <div className="text-center">
          {firstTime ? (
            <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-mint-soft px-3 py-1 text-[13px] font-semibold text-link-hover">
              <Icon name="check" size={14} strokeWidth={2.6} />
              Empresa {org.name} criada
            </p>
          ) : trial ? (
            <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-mint-soft px-3 py-1 text-[13px] font-semibold text-link-hover">
              <Icon name="zap" size={14} strokeWidth={2.4} />
              {TRIAL_DAYS} dias grátis para testar
            </p>
          ) : null}
          <h1 className="font-display text-[28px] leading-tight font-bold tracking-tight text-ink sm:text-[36px]">
            {trial ? 'Comece com 7 dias grátis' : 'Assine o Tera'}
          </h1>
          <p className="mt-2.5 text-[15px] text-muted sm:text-base">
            {firstTime
              ? 'Último passo: escolha o plano e comece o teste grátis. Preço certo em cada peça, orçamento com a sua marca e o financeiro no lugar.'
              : trial
                ? 'Preço certo em cada peça, orçamento com a sua marca e o financeiro no lugar. Cancele quando quiser.'
                : `Cobrança hoje e automática a cada ${interval === 'month' ? 'mês' : 'ano'}. Cancele quando quiser.`}
          </p>
        </div>

        <div className="no-scrollbar mt-6 -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className="flex w-max min-w-full justify-center">
            <Segmented
              label="Período do plano"
              size="lg"
              value={interval}
              onChange={setPlanInterval}
              options={[
                { value: 'month', label: 'Mensal' },
                { value: 'year', label: `Anual · −${YEARLY_SAVING}%` },
              ]}
            />
          </div>
        </div>

        <Card className="mt-6 p-6 shadow-auth sm:p-8">
          <p className="text-[13px] font-semibold tracking-wider text-muted uppercase">
            Plano Tera · {plan.label}
          </p>
          <p className="mt-1.5 flex items-baseline gap-1">
            <span className="font-display text-[40px] leading-[1.1] font-bold text-ink">
              {money(plan.amount)}
            </span>
            <span className="text-[15px] text-muted">{plan.per}</span>
          </p>
          <p className="mt-1 text-[13px] text-muted">
            {interval === 'year'
              ? `Equivale a ${money(Math.round((plan.amount / 12) * 100) / 100)} por mês, cobrado de uma vez.`
              : 'Cobrado todo mês no cartão.'}
          </p>
          {interval === 'year' ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-mint-tint px-2.5 py-1 text-[13px] font-semibold text-link-hover">
              <Icon name="check" size={14} strokeWidth={2.6} />
              Você economiza {money(PLANS.month.amount * 12 - PLANS.year.amount)} no ano
            </p>
          ) : null}
          <div className="mt-5 border-t border-divider pt-5" />
          <ul className="flex flex-col gap-2.5">
            {PLAN_FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-2 text-sm text-ink">
                <Icon
                  name="check"
                  size={18}
                  strokeWidth={2.4}
                  className="mt-px shrink-0 text-link"
                />
                {feature}
              </li>
            ))}
          </ul>
          <Button
            size="lg"
            className="mt-6 w-full"
            disabled={busy}
            onClick={() => void subscribe()}
          >
            {busy ? 'Abrindo pagamento…' : trial ? 'Começar 7 dias grátis' : 'Assinar'}
          </Button>
          {error ? (
            <p role="alert" className="mt-2 text-[13px] text-danger">
              {error}
            </p>
          ) : null}
          <p className="mt-3 text-center text-xs text-muted">
            {trial
              ? `Hoje você paga ${money(0)}. Pedimos o cartão agora e a primeira cobrança de ${money(plan.amount)} só acontece depois de ${TRIAL_DAYS} dias. Avisamos antes.`
              : `Pagamento com cartão de crédito, processado pelo Stripe.`}
          </p>
        </Card>

        <ul className="mt-5 flex flex-col gap-2 text-[13px] text-muted sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-5">
          <li className="flex items-center gap-2">
            <Icon name="shield" size={15} strokeWidth={2} className="shrink-0 text-link" />
            Pagamento seguro pelo Stripe
          </li>
          <li className="flex items-center gap-2">
            <Icon name="check" size={15} strokeWidth={2.4} className="shrink-0 text-link" />
            Cancele quando quiser, sem multa
          </li>
          <li>
            <a
              href={supportWhatsappUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-mint-dark"
            >
              <Icon name="message" size={15} strokeWidth={2} className="shrink-0 text-link" />
              Dúvidas? Fale no WhatsApp
            </a>
          </li>
        </ul>
      </>
    )
  }

  return (
    <div className="relative min-h-dvh overflow-hidden bg-ice">
      {/* Fundo decorativo: dois brilhos e uma malha de pontos que some na descida. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(760px_380px_at_50%_-80px,var(--color-mint-tint),transparent_70%),radial-gradient(620px_420px_at_8%_90%,rgba(37,125,224,0.07),transparent_70%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-16 h-[520px] [background-image:radial-gradient(var(--color-line)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.35),transparent)] opacity-60"
      />
      <header className="relative border-b border-white/10 bg-ink">
        <div className="mx-auto flex h-16 w-full max-w-[1100px] items-center justify-between gap-3 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <TeraLogo size={32} />
            <span className="font-display text-xl font-bold tracking-tight text-white">tera</span>
            <span className="hidden min-w-0 truncate border-l border-white/15 pl-2.5 text-sm text-on-dark-2 sm:block">
              {org.name}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void supabase.auth.signOut()}
            className="flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-on-dark hover:text-white focus-visible:outline-2 focus-visible:outline-mint"
          >
            <Icon name="logout" size={18} />
            Sair
          </button>
        </div>
      </header>
      <main className="relative mx-auto max-w-[560px] px-4 pt-8 pb-[calc(3rem+env(safe-area-inset-bottom))] sm:pt-12">
        {logoWarning ? (
          <p role="status" className="mb-4 text-[13px] text-warn-dark">
            {logoWarning}
          </p>
        ) : null}
        {body}
        {data && !live && !data.exempt && !returning && !firstTime ? (
          <p className="mt-6 text-center text-[13px] text-muted">
            Quer só consultar ou exportar seus dados?{' '}
            <Link to="/" className="font-semibold text-link underline-offset-2 hover:underline">
              Abrir o Tera
            </Link>
          </p>
        ) : null}
      </main>
    </div>
  )
}
