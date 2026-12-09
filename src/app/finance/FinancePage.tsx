import { useSearchParams } from 'react-router'
import { EmptyState } from '../../components/EmptyState'
import { canSeeCosts } from '../../components/layout/nav'
import { PageBody, PageHeader } from '../../components/ui/PageHeader'
import { Tabs } from '../../components/ui/Tabs'
import { useOrg } from '../../lib/org/OrgProvider'
import { AccountsTab } from './AccountsTab'
import { EntriesTab } from './EntriesTab'
import { TransactionsTab } from './TransactionsTab'

type TabKey = 'entries' | 'transactions' | 'accounts'
const TABS: { value: TabKey; label: string }[] = [
  { value: 'entries', label: 'A pagar / receber' },
  { value: 'transactions', label: 'Movimentações' },
  { value: 'accounts', label: 'Contas & Caixas' },
]

/** Financeiro (proprietário e admin): títulos, movimentações e contas/caixas. A aba fica na URL. */
export default function FinancePage() {
  const { activeMembership } = useOrg()
  const [params, setParams] = useSearchParams()
  const org = activeMembership?.organization
  if (!org) return null

  const requested = params.get('tab')
  const tab: TabKey = TABS.some((t) => t.value === requested) ? (requested as TabKey) : 'entries'

  if (!canSeeCosts(activeMembership?.role)) {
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
        subtitle="Contas a pagar e a receber, movimentações e saldo de cada conta"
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
      <div role="tabpanel" id={`finance-panel-${tab}`} aria-labelledby={`finance-tab-${tab}`}>
        {tab === 'entries' ? <EntriesTab orgId={org.id} /> : null}
        {tab === 'transactions' ? <TransactionsTab orgId={org.id} /> : null}
        {tab === 'accounts' ? <AccountsTab orgId={org.id} /> : null}
      </div>
    </PageBody>
  )
}
