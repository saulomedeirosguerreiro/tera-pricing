import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Button } from '../../components/Button'
import { Icon } from '../../components/icons'
import { Badge } from '../../components/ui/Badge'
import {
  financeKeys,
  listEntries,
  listTransactions,
  type FinancialEntry,
  type FinancialTransaction,
} from '../../lib/api/finance'
import type { Sale } from '../../lib/api/sales'
import {
  ENTRY_SITUATION_TONE,
  dueLabel,
  entryOpenAmount,
  entrySituation,
  entrySituationLabel,
  salePlanAlert,
  saleUnplannedAmount,
} from '../../lib/finance/entries'
import { money } from '../../lib/format'
import { useIsTablet } from '../../lib/useBreakpoint'
import { ActionMenu } from '../../components/ui/ActionMenu'
import { formatDay, todayIso } from '../../lib/quotes/commissionReport'
import { EditEntrySheet, NewEntrySheet, SettleSheet } from '../finance/EntrySheets'
import { methodLabel, useFinanceLookups } from '../finance/financeHelpers'
import { RowAction } from '../finance/financeShared'
import { TransactionSheet } from '../finance/TransactionsTab'

type Dialog =
  | { kind: 'plan' }
  | { kind: 'cost' }
  | { kind: 'direct'; direction: 'in' | 'out' }
  | { kind: 'settle'; entry: FinancialEntry }
  | { kind: 'edit'; entry: FinancialEntry }
  | null

function Tile({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'warn' }) {
  return (
    <div className="min-w-0 rounded-[10px] bg-ice p-3">
      <p className="text-xs text-muted">{label}</p>
      <p
        className={`mt-1 text-[15px] font-semibold whitespace-nowrap tabular-nums ${tone === 'good' ? 'text-link-hover' : tone === 'warn' ? 'text-warn-ink' : 'text-ink'}`}
      >
        {value}
      </p>
    </div>
  )
}

function Section({
  title,
  actions,
  children,
}: {
  title: string
  actions: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </div>
      {children}
    </section>
  )
}

/**
 * Extrato de uma venda: quanto vale, quanto entrou, o que ainda vai entrar (parcelas) e o que ela
 * custou (comissão, material…). É daqui que se define o recebimento e se dá baixa nas parcelas.
 * Usado na tela de Vendas e dentro do pedido.
 */
export function SaleLedger({
  sale,
  stickyAction = false,
}: {
  sale: Sale
  /** Dentro de um painel, no celular: "Definir recebimento" fica preso no rodapé. */
  stickyAction?: boolean
}) {
  const roomy = useIsTablet()
  const pinned = stickyAction && !roomy && sale.status === 'active'
  const orgId = sale.organization_id
  const { accounts: accountsQuery, categories: categoriesQuery } = useFinanceLookups(orgId)
  const entriesQuery = useQuery({
    queryKey: financeKeys.entries(orgId),
    queryFn: () => listEntries(orgId),
  })
  const transactionsQuery = useQuery({
    queryKey: financeKeys.transactions(orgId),
    queryFn: () => listTransactions(orgId),
  })
  const [dialog, setDialog] = useState<Dialog>(null)

  const today = todayIso()
  const accounts = accountsQuery.data ?? []
  const categories = categoriesQuery.data ?? []
  const entries = (entriesQuery.data ?? []).filter((e) => e.sale_id === sale.id)
  const transactions = (transactionsQuery.data ?? []).filter((t) => t.sale_id === sale.id)
  const receivables = entries.filter((e) => e.direction === 'receivable')
  const payables = entries.filter((e) => e.direction === 'payable')
  const directIn = transactions.filter((t) => t.direction === 'in' && !t.entry_id)
  const directOut = transactions.filter((t) => t.direction === 'out' && !t.entry_id)
  const unplanned = saleUnplannedAmount(sale)
  const alert = salePlanAlert(sale, money)
  const active = sale.status === 'active'
  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? '—'

  const entryRow = (entry: FinancialEntry) => {
    const situation = entrySituation(entry, today)
    const open = entryOpenAmount(entry)
    const receivable = entry.direction === 'receivable'
    return (
      <li
        key={entry.id}
        className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
      >
        <span className="min-w-0 text-[13px]">
          <span className="font-semibold text-ink">{money(entry.amount)}</span>
          <span className="text-muted">
            {entry.installment_number
              ? ` · ${entry.installment_number}/${entry.installment_count}`
              : ''}
            {!receivable && (entry.counterparty_name || entry.description)
              ? ` · ${entry.counterparty_name ?? entry.description}`
              : ''}
            {' · '}
            {situation === 'paid' && entry.settled_on
              ? `em ${formatDay(entry.settled_on)}`
              : `vence ${formatDay(entry.due_date)}`}
            {situation !== 'paid' && situation !== 'cancelled'
              ? ` (${dueLabel(entry.due_date, today)})`
              : ''}
          </span>
          {entry.paid_amount > 0 && open > 0 ? (
            <span className="block text-xs text-muted">
              {receivable ? 'recebido' : 'pago'} {money(entry.paid_amount)} · falta {money(open)}
            </span>
          ) : null}
        </span>
        <span className="flex shrink-0 items-center gap-1 max-sm:-ml-2 max-sm:flex-row-reverse max-sm:justify-end">
          <Badge tone={ENTRY_SITUATION_TONE[situation]}>
            {entrySituationLabel(situation, entry.direction)}
          </Badge>
          {open > 0 ? (
            <RowAction onClick={() => setDialog({ kind: 'settle', entry })}>
              {receivable ? 'Receber' : 'Pagar'}
            </RowAction>
          ) : null}
          <RowAction onClick={() => setDialog({ kind: 'edit', entry })}>Detalhes</RowAction>
        </span>
      </li>
    )
  }

  const directRow = (tx: FinancialTransaction) => (
    <li key={tx.id} className="flex flex-wrap items-center justify-between gap-x-3 px-3 py-2">
      <span className="min-w-0 text-[13px]">
        <span className="font-semibold text-ink">{money(tx.amount)}</span>
        <span className="text-muted">
          {' '}
          · {formatDay(tx.occurred_on)} · {accountName(tx.account_id)}
          {tx.payment_method ? ` · ${methodLabel(tx.payment_method)}` : ''}
          {tx.description ? ` · ${tx.description}` : ''}
        </span>
      </span>
      <Badge tone="gray">Lançamento direto</Badge>
    </li>
  )

  const listClass = 'divide-y divide-divider rounded-[10px] border border-line-soft'

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Tile label="Total da venda" value={money(sale.total_amount)} />
        <Tile label="Recebido" value={money(sale.received_amount)} tone="good" />
        <Tile label="A receber" value={money(sale.receivable_open_amount)} />
        <Tile
          label="Sem previsão"
          value={money(Math.max(0, unplanned))}
          tone={unplanned >= 0.01 ? 'warn' : undefined}
        />
      </div>
      {alert ? (
        <p
          role="alert"
          className="flex items-start gap-1.5 rounded-lg border border-warn-line bg-warn-surface px-3 py-2 text-[13px] text-warn-ink"
        >
          <Icon name="alert" size={15} className="mt-px shrink-0" />
          {alert}
        </p>
      ) : null}

      <Section
        title="Recebimentos"
        actions={
          active ? (
            <>
              {pinned ? null : (
                <Button
                  size="sm"
                  className="max-sm:!h-11"
                  onClick={() => setDialog({ kind: 'plan' })}
                >
                  Definir recebimento
                </Button>
              )}
              <ActionMenu
                label="Mais ações de recebimento"
                items={[
                  {
                    label: 'Lançar entrada',
                    onSelect: () => setDialog({ kind: 'direct', direction: 'in' }),
                  },
                ]}
              />
            </>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              className="max-sm:!h-11"
              onClick={() => setDialog({ kind: 'direct', direction: 'out' })}
            >
              Lançar estorno
            </Button>
          )
        }
      >
        {receivables.length + directIn.length === 0 ? (
          <p className="text-[13px] text-muted">
            Nada previsto ainda. Defina como o cliente vai pagar: à vista, entrada + saldo ou em
            parcelas.
          </p>
        ) : (
          <ul className={listClass}>
            {receivables.map(entryRow)}
            {directIn.map(directRow)}
          </ul>
        )}
      </Section>

      <Section
        title="Custos da venda"
        actions={
          <>
            <Button
              size="sm"
              variant="secondary"
              className="max-sm:!h-11"
              onClick={() => setDialog({ kind: 'cost' })}
            >
              Nova conta a pagar
            </Button>
            <ActionMenu
              label="Mais ações de custo"
              items={[
                {
                  label: 'Lançar saída',
                  hidden: !active,
                  onSelect: () => setDialog({ kind: 'direct', direction: 'out' }),
                },
              ]}
            />
          </>
        }
      >
        {payables.length + directOut.length === 0 ? (
          <p className="text-[13px] text-muted">
            Nenhum custo ligado a esta venda (comissão, material, frete…).
          </p>
        ) : (
          <>
            <ul className={listClass}>
              {payables.map(entryRow)}
              {directOut.map(directRow)}
            </ul>
            <p className="text-[13px] text-muted">
              Pago {money(sale.costs_paid_amount)} · a pagar {money(sale.payable_open_amount)}
            </p>
          </>
        )}
      </Section>

      {pinned ? (
        <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 border-t border-line-soft bg-white px-4 py-3">
          <Button className="h-12 w-full" onClick={() => setDialog({ kind: 'plan' })}>
            Definir recebimento
          </Button>
        </div>
      ) : null}

      {dialog?.kind === 'plan' ? (
        <NewEntrySheet
          orgId={orgId}
          accounts={accounts}
          categories={categories}
          sale={sale}
          direction="receivable"
          suggestedTotal={unplanned > 0 ? unplanned : null}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'cost' ? (
        <NewEntrySheet
          orgId={orgId}
          accounts={accounts}
          categories={categories}
          sale={sale}
          direction="payable"
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'direct' ? (
        <TransactionSheet
          orgId={orgId}
          accounts={accounts}
          categories={categories}
          saleId={sale.id}
          direction={dialog.direction}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'settle' ? (
        <SettleSheet
          orgId={orgId}
          entry={dialog.entry}
          accounts={accounts}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'edit' ? (
        <EditEntrySheet
          orgId={orgId}
          entry={dialog.entry}
          accounts={accounts}
          categories={categories}
          payments={transactions.filter((t) => t.entry_id === dialog.entry.id)}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  )
}
