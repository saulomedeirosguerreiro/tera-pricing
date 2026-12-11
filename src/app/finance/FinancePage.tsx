import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useSearchParams } from 'react-router'
import { EmptyState } from '../../components/EmptyState'
import { canSeeCosts } from '../../components/layout/nav'
import { PageBody, PageHeader } from '../../components/ui/PageHeader'
import { Tabs } from '../../components/ui/Tabs'
import { listCashDays } from '../../lib/api/cashClosings'
import { financeKeys } from '../../lib/api/finance'
import { generateRecurringEntries } from '../../lib/api/recurrences'
import { useOrg } from '../../lib/org/OrgProvider'
import { AccountsTab } from './AccountsTab'
import { ClosingTab } from './closing/ClosingTab'
import { EntriesTab } from './EntriesTab'
import { OverviewTab } from './overview/OverviewTab'
import { TransactionsTab } from './TransactionsTab'

type TabKey = 'overview' | 'entries' | 'transactions' | 'accounts' | 'closing'
const TABS: { value: TabKey; label: string }[] = [
  { value: 'overview', label: 'Visão geral' },
  { value: 'entries', label: 'A pagar / receber' },
  { value: 'transactions', label: 'Movimentações' },
  { value: 'accounts', label: 'Contas & Caixas' },
  { value: 'closing', label: 'Fechamento' },
]

/** Financeiro (proprietário e admin): visão geral, títulos, movimentações, contas/caixas e fechamento. A aba fica na URL. */
export default function FinancePage() {
  const { activeMembership } = useOrg()
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()
  const org = activeMembership?.organization
  const manager = canSeeCosts(activeMembership?.role)
  const daysQuery = useQuery({
    queryKey: financeKeys.cashDays(org?.id),
    queryFn: () => listCashDays(org!.id),
    enabled: !!org && manager,
  })
  // Contas recorrentes: cria o que falta até 60 dias à frente. Idempotente no banco; aqui roda
  // uma vez por visita e só recarrega as contas se algo novo foi criado.
  const orgId = manager ? org?.id : undefined
  useEffect(() => {
    if (!orgId) return
    let cancelled = false
    generateRecurringEntries(orgId)
      .then((created) => {
        if (created > 0 && !cancelled) {
          void queryClient.invalidateQueries({ queryKey: financeKeys.entries(orgId) })
        }
      })
      .catch(() => {
        // Sem isso a tela continua funcionando; a geração tenta de novo na próxima visita.
      })
    return () => {
      cancelled = true
    }
  }, [orgId, queryClient])

  if (!org) return null

  const requested = params.get('tab')
  const tab: TabKey = TABS.some((t) => t.value === requested) ? (requested as TabKey) : 'overview'

  const pendingDays = (daysQuery.data ?? []).filter((d) => d.status === 'pending').length

  if (!manager) {
    return (
      <PageBody>
        <PageHeader title="Financeiro" />
        <EmptyState
          icon="lock"
          title="Acesso restrito"
          description="O financeiro é visível só para proprietário e admin da empresa."
        />
      </PageBody>
    )
  }

  return (
    <PageBody>
      <PageHeader
        title="Financeiro"
        subtitle="Visão geral do caixa, contas a pagar e a receber, movimentações e fechamento"
      />
      <div className="mb-5">
        <Tabs
          label="Seções do financeiro"
          tabs={TABS}
          value={tab}
          onChange={(value) => setParams({ tab: value }, { replace: true })}
          idPrefix="finance"
        />
      </div>
      {pendingDays > 0 && tab !== 'closing' ? (
        <p className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-warn-line bg-warn-surface px-4 py-3 text-sm text-warn-ink">
          {pendingDays === 1
            ? 'Há 1 dia com movimentação sem fechamento de caixa.'
            : `Há ${pendingDays} dias com movimentação sem fechamento de caixa.`}
          <button
            type="button"
            className="-my-2 inline-flex min-h-11 items-center font-semibold underline focus-visible:outline-2 focus-visible:outline-mint-dark"
            onClick={() => setParams({ tab: 'closing' }, { replace: true })}
          >
            Fechar agora
          </button>
        </p>
      ) : null}
      <div role="tabpanel" id={`finance-panel-${tab}`} aria-labelledby={`finance-tab-${tab}`}>
        {tab === 'overview' ? (
          <OverviewTab
            orgId={org.id}
            onOpenTab={(value) => setParams({ tab: value }, { replace: true })}
          />
        ) : null}
        {tab === 'entries' ? <EntriesTab orgId={org.id} /> : null}
        {tab === 'transactions' ? <TransactionsTab orgId={org.id} /> : null}
        {tab === 'accounts' ? <AccountsTab orgId={org.id} /> : null}
        {tab === 'closing' ? <ClosingTab orgId={org.id} /> : null}
      </div>
    </PageBody>
  )
}
