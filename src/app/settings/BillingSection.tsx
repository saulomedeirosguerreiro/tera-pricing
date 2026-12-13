import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Button } from '../../components/Button'
import { Icon } from '../../components/icons'
import { Badge, type BadgeTone } from '../../components/ui/Badge'
import { Card, CardHeader } from '../../components/ui/Card'
import { useConfirm } from '../../components/ui/ConfirmDialog'
import { getBillingStatus } from '../../lib/api/billing'
import { billingDate, daysWord, PLANS, STATUS_LABEL } from '../../lib/billing/access'
import { money } from '../../lib/format'
import { useBillingSync, usePortal } from '../billing/useBilling'
import { DataExportList } from '../billing/DataExportList'

const STATUS_TONE: Record<string, BadgeTone> = {
  trialing: 'mint',
  active: 'green',
  past_due: 'orange',
  unpaid: 'red',
  canceled: 'gray',
  incomplete: 'orange',
  none: 'gray',
}

/** Configurações › Assinatura (proprietário/admin): situação, próxima cobrança e o portal. */
export function BillingSection({ orgId }: { orgId: string }) {
  const navigate = useNavigate()
  const portal = usePortal(orgId)
  const confirm = useConfirm()
  const [exporting, setExporting] = useState(false)
  const [params, setParams] = useSearchParams()
  const { sync, syncing, error: syncError } = useBillingSync(orgId)
  const asked = useRef(false)
  const status = useQuery({ queryKey: ['billing', orgId], queryFn: () => getBillingStatus(orgId) })
  const s = status.data

  // Na volta do portal do Stripe: o webhook pode não ter chegado, então perguntamos nós mesmos.
  // Sem isso, quem acabou de cancelar vê a tela de antes, com o botão de cancelar ainda ali.
  useEffect(() => {
    if (params.get('portal') !== 'ok' || asked.current) return
    asked.current = true
    const next = new URLSearchParams(params)
    next.delete('portal')
    setParams(next, { replace: true })
    void sync()
  }, [params, setParams, sync])

  if (status.isLoading) return <p className="text-sm text-muted">Carregando…</p>
  if (!s) return <p className="text-sm text-danger">Não foi possível carregar a assinatura.</p>

  const plan = s.plan_interval ? PLANS[s.plan_interval] : null
  // Cancelar é uma viagem ao portal do Stripe, que registra o motivo e confirma. O app só avisa
  // antes o que muda, com a data certa: no teste vale o fim do teste, depois o fim do período.
  const canCancel = ['trialing', 'active'].includes(s.status) && !s.cancel_at_period_end && !syncing
  const endsAt = s.status === 'trialing' ? s.trial_ends_at : s.current_period_end

  async function cancel() {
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
  const amount = s.plan_amount != null ? s.plan_amount / 100 : plan?.amount

  const rows: { label: string; value: string }[] = []
  if (plan) rows.push({ label: 'Plano', value: `${plan.label} · ${money(amount)}${plan.per}` })
  if (s.status === 'trialing' && s.trial_ends_at) {
    rows.push({
      label: 'Teste grátis',
      value: `até ${billingDate(s.trial_ends_at)} (${s.trial_days_left === 0 ? 'termina hoje' : `faltam ${daysWord(s.trial_days_left ?? 0)}`})`,
    })
  }
  if (s.next_charge_at && s.next_charge_amount != null) {
    rows.push({
      label: 'Próxima cobrança',
      value: `${billingDate(s.next_charge_at)} · ${money(s.next_charge_amount / 100)}`,
    })
  }
  if (s.cancel_at_period_end) {
    const end = s.status === 'trialing' ? s.trial_ends_at : s.current_period_end
    rows.push({ label: 'Cancelamento', value: `acesso até ${billingDate(end)}, sem nova cobrança` })
  }
  if (s.card_last4) {
    rows.push({
      label: 'Cartão',
      value: `${s.card_brand ? s.card_brand.toUpperCase() + ' ' : ''}final ${s.card_last4}`,
    })
  }

  return (
    <div className="flex max-w-[720px] flex-col gap-5">
      <Card className="p-5 sm:p-6">
        <CardHeader
          title="Assinatura"
          subtitle={
            s.exempt
              ? 'Acesso liberado para esta empresa, sem cobrança.'
              : 'Pagamento pelo Stripe, só com cartão de crédito.'
          }
          action={
            <Badge tone={s.exempt ? 'green' : (STATUS_TONE[s.status] ?? 'gray')}>
              {s.exempt ? 'Liberada' : (STATUS_LABEL[s.status] ?? s.status)}
            </Badge>
          }
        />
        {rows.length > 0 ? (
          <dl className="divide-y divide-divider rounded-xl border border-line-soft">
            {rows.map((row) => (
              <div
                key={row.label}
                className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 px-4 py-3 text-sm"
              >
                <dt className="text-muted">{row.label}</dt>
                <dd className="font-medium text-ink">{row.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {s.status === 'past_due' ? (
          <p className="mt-4 rounded-xl border border-warn-line bg-warn-surface px-4 py-3 text-sm text-warn-ink">
            Não conseguimos cobrar o cartão. Atualize o cartão para evitar o bloqueio.
          </p>
        ) : null}

        {!s.exempt ? (
          <div className="mt-5 flex flex-wrap gap-2">
            {s.has_customer ? (
              <Button disabled={portal.busy} onClick={() => void portal.open()}>
                {portal.busy ? 'Abrindo…' : 'Gerenciar assinatura'}
              </Button>
            ) : null}
            {!['trialing', 'active', 'past_due', 'unpaid'].includes(s.status) ? (
              <Button
                variant={s.has_customer ? 'secondary' : 'primary'}
                onClick={() => void navigate('/billing')}
              >
                Escolher plano
              </Button>
            ) : null}
            {canCancel ? (
              <Button variant="danger" disabled={portal.busy} onClick={() => void cancel()}>
                Cancelar assinatura
              </Button>
            ) : null}
            {s.has_customer ? (
              <Button variant="secondary" disabled={syncing} onClick={() => void sync()}>
                {syncing ? 'Conferindo…' : 'Verificar agora'}
              </Button>
            ) : null}
          </div>
        ) : null}
        {syncing ? (
          <p role="status" className="mt-2 text-[13px] text-muted">
            Conferindo sua assinatura no Stripe…
          </p>
        ) : null}
        {portal.error ? <p className="mt-2 text-[13px] text-danger">{portal.error}</p> : null}
        {syncError ? <p className="mt-2 text-[13px] text-danger">{syncError}</p> : null}
        {s.has_customer && !s.exempt ? (
          <p className="mt-3 text-[13px] text-muted">
            Em “Gerenciar assinatura” você troca o cartão, muda entre mensal e anual, cancela e
            baixa as faturas. Se mudou algo por lá e esta tela ainda mostra o de antes, use
            “Verificar agora”.
          </p>
        ) : null}
      </Card>

      <Card className="p-5 sm:p-6">
        <CardHeader
          title="Exportar meus dados"
          subtitle="Planilhas CSV com orçamentos, clientes, produtos e o financeiro."
          action={
            <Button
              size="sm"
              variant="secondary"
              aria-expanded={exporting}
              onClick={() => setExporting((v) => !v)}
            >
              <Icon name="download" size={16} />
              {exporting ? 'Fechar' : 'Exportar'}
            </Button>
          }
        />
        {exporting ? <DataExportList organizationId={orgId} canManage /> : null}
      </Card>
    </div>
  )
}
