import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '../../../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../../../components/EmptyState'
import { Icon } from '../../../components/icons'
import { AnimatedItem, AnimatedList } from '../../../components/motion/AnimatedList'
import { Badge } from '../../../components/ui/Badge'
import { Sheet } from '../../../components/ui/Sheet'
import {
  financeKeys,
  invalidateFinance,
  type FinancialAccount,
  type FinancialCategory,
} from '../../../lib/api/finance'
import {
  deleteRecurrence,
  listRecurrences,
  setRecurrenceActive,
  type Recurrence,
} from '../../../lib/api/recurrences'
import { friendlyError } from '../../../lib/errors'
import { endLabel, nextOccurrences, scheduleLabel } from '../../../lib/finance/recurrence'
import { money } from '../../../lib/format'
import { formatDay, todayIso } from '../../../lib/quotes/commissionReport'
import type { FormMessage } from '../financeHelpers'
import { Message, RowAction } from '../financeShared'
import { RecurrenceSheet } from './RecurrenceSheet'
import { ActionRow } from '../../../components/ui/ActionRow'
import { useConfirm } from '../../../components/ui/ConfirmDialog'

type Props = {
  orgId: string
  accounts: FinancialAccount[]
  categories: FinancialCategory[]
  onClose: () => void
}

/** As contas recorrentes da empresa: criar, editar, pausar e excluir. */
export function RecurrencesSheet({ orgId, accounts, categories, onClose }: Props) {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: financeKeys.recurrences(orgId),
    queryFn: () => listRecurrences(orgId),
  })
  const [form, setForm] = useState<Recurrence | 'new' | null>(null)
  const [message, setMessage] = useState<FormMessage>(null)
  const today = todayIso()

  async function run(action: () => Promise<void>, fallback: string) {
    setMessage(null)
    try {
      await action()
      await invalidateFinance(queryClient, orgId)
    } catch (err) {
      setMessage({ kind: 'error', text: friendlyError(err, fallback) })
    }
  }

  const confirm = useConfirm()
  async function remove(recurrence: Recurrence) {
    const ok = await confirm({
      title: `Excluir a recorrência "${recurrence.description}"?`,
      body: 'As contas futuras em aberto saem; o que já venceu ou foi pago continua.',
      confirmLabel: 'Excluir recorrência',
      danger: true,
    })
    if (!ok) return
    void run(() => deleteRecurrence(recurrence.id), 'Não foi possível excluir a recorrência.')
  }

  // Um formulário por vez: a lista dá lugar a ele e volta ao fechar.
  if (form) {
    return (
      <RecurrenceSheet
        orgId={orgId}
        accounts={accounts}
        categories={categories}
        recurrence={form === 'new' ? undefined : form}
        onClose={() => setForm(null)}
      />
    )
  }

  const items = query.data ?? []
  return (
    <Sheet
      open
      onClose={onClose}
      title="Contas recorrentes"
      placement="center"
      wide
      footer={
        <ActionRow align="between">
          <Button variant="secondary" onClick={onClose}>
            Fechar
          </Button>
          <Button onClick={() => setForm('new')}>
            <Icon name="plus" size={16} />
            Nova recorrência
          </Button>
        </ActionRow>
      }
    >
      <div className="flex flex-col gap-3">
        {query.isLoading ? <LoadingBlock /> : null}
        {query.isError ? <ErrorState onRetry={() => void query.refetch()} /> : null}
        {query.isSuccess && items.length === 0 ? (
          <EmptyState
            icon="coins"
            title="Nenhuma conta recorrente"
            description="Cadastre aluguel, internet, mensalidades: as contas entram sozinhas todo mês."
          />
        ) : null}
        <ul className="flex flex-col">
          <AnimatedList>
            {items.map((recurrence) => {
              const next = recurrence.active ? nextOccurrences(recurrence, today, 1)[0] : undefined
              return (
                <AnimatedItem key={recurrence.id}>
                  <div className="pb-3">
                    <div className="rounded-xl border border-line-soft p-3 sm:p-4">
                      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold text-ink">
                            {recurrence.description}
                            {recurrence.counterparty_name ? (
                              <span className="font-normal text-muted">
                                {' '}
                                · {recurrence.counterparty_name}
                              </span>
                            ) : null}
                          </p>
                          <p className="text-[13px] text-muted">
                            {scheduleLabel(recurrence.frequency, recurrence.start_date)} ·{' '}
                            {endLabel(recurrence)}
                          </p>
                          <p className="text-[13px] text-muted">
                            {!recurrence.active
                              ? 'Pausada: nenhuma conta nova é gerada.'
                              : next
                                ? `Próxima em ${formatDay(next)}`
                                : 'Encerrada: não há próximas datas.'}
                          </p>
                        </div>
                        <div className="text-right">
                          <p
                            className={`text-[15px] font-bold ${recurrence.direction === 'receivable' ? 'text-link-hover' : 'text-danger'}`}
                          >
                            {money(recurrence.amount)}
                          </p>
                          <Badge tone={recurrence.active ? (next ? 'green' : 'slate') : 'orange'}>
                            {!recurrence.active ? 'Pausada' : next ? 'Ativa' : 'Encerrada'}
                          </Badge>
                        </div>
                      </div>
                      <div className="mt-1 -ml-2 flex flex-wrap gap-1">
                        <RowAction onClick={() => setForm(recurrence)}>Editar</RowAction>
                        <RowAction
                          onClick={() =>
                            void run(
                              () => setRecurrenceActive(recurrence.id, !recurrence.active),
                              'Não foi possível atualizar a recorrência.',
                            )
                          }
                        >
                          {recurrence.active ? 'Pausar' : 'Retomar'}
                        </RowAction>
                        <RowAction danger onClick={() => void remove(recurrence)}>
                          Excluir
                        </RowAction>
                      </div>
                    </div>
                  </div>
                </AnimatedItem>
              )
            })}
          </AnimatedList>
        </ul>
        <Message message={message} />
      </div>
    </Sheet>
  )
}
