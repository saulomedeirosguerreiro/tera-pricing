import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState, LoadingBlock } from '../../components/EmptyState'
import { Icon } from '../../components/icons'
import { SelectField, TextAreaField, TextField } from '../../components/TextField'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { Segmented } from '../../components/ui/Segmented'
import { Sheet } from '../../components/ui/Sheet'
import {
  createAccount,
  createTransfer,
  deleteAccount,
  invalidateFinance,
  setAccountArchived,
  updateAccount,
  type FinancialAccount,
} from '../../lib/api/finance'
import { friendlyError } from '../../lib/errors'
import { ACCOUNT_COLORS, ACCOUNT_KIND_OPTIONS, accountKindLabel } from '../../lib/finance/entries'
import { money } from '../../lib/format'
import { todayIso } from '../../lib/quotes/commissionReport'
import {
  accountSchema,
  fieldErrors,
  transferSchema,
  type AccountFormValues,
  type TransferFormValues,
} from '../../lib/validation/finance'
import { AccountSelect, Message, MoneyField, RowAction, Stat, StatStrip } from './financeShared'
import { tdClass, thClass, useFinanceLookups, type FormMessage } from './financeHelpers'
import { ActionRow } from '../../components/ui/ActionRow'
import { useConfirm } from '../../components/ui/ConfirmDialog'

type Scope = 'active' | 'all' | 'archived'
const SCOPE_OPTIONS: { value: Scope; label: string }[] = [
  { value: 'active', label: 'Ativas' },
  { value: 'all', label: 'Todas' },
  { value: 'archived', label: 'Arquivadas' },
]

/** Contas & Caixas: onde o dinheiro está. O saldo vem das movimentações, nunca é digitado. */
export function AccountsTab({ orgId }: { orgId: string }) {
  const queryClient = useQueryClient()
  const { accounts: accountsQuery } = useFinanceLookups(orgId)
  const [scope, setScope] = useState<Scope>('active')
  const [editing, setEditing] = useState<FinancialAccount | 'new' | null>(null)
  const [transferring, setTransferring] = useState(false)
  const [message, setMessage] = useState<FormMessage>(null)

  const accounts = useMemo(() => accountsQuery.data ?? [], [accountsQuery.data])
  const active = accounts.filter((a) => a.archived_at == null)
  const listed = accounts.filter((a) =>
    scope === 'all' ? true : scope === 'active' ? a.archived_at == null : a.archived_at != null,
  )
  const total = Math.round(active.reduce((sum, a) => sum + a.balance, 0) * 100) / 100
  const defaultAccount = active.find((a) => a.is_default)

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
  async function remove(account: FinancialAccount) {
    const ok = await confirm({
      title: `Excluir a conta "${account.name}"?`,
      body: 'Só dá para excluir conta sem movimentações.',
      confirmLabel: 'Excluir conta',
      danger: true,
    })
    if (!ok) return
    void run(
      () => deleteAccount(account.id),
      'Não foi possível excluir. Contas com movimentações só podem ser arquivadas.',
    )
  }

  if (accountsQuery.isLoading) return <LoadingBlock />
  if (accountsQuery.isError) return <ErrorState onRetry={() => void accountsQuery.refetch()} />

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Contas exibidas"
          options={SCOPE_OPTIONS}
          value={scope}
          onChange={setScope}
          tone="light"
          size="lg"
        />
        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            disabled={active.length < 2}
            onClick={() => setTransferring(true)}
          >
            Transferir
          </Button>
          <Button onClick={() => setEditing('new')}>
            <Icon name="plus" size={16} />
            Nova conta
          </Button>
        </div>
      </div>

      <StatStrip>
        <Stat label="Saldo total" value={money(total)} tone={total < 0 ? 'bad' : 'good'} />
        <Stat label="Contas ativas" value={active.length} />
        <Stat
          label="Conta padrão"
          value={<span className="text-[17px]">{defaultAccount?.name ?? '—'}</span>}
        />
      </StatStrip>

      <Message message={message} />

      {listed.length === 0 ? (
        <EmptyState
          icon="coins"
          title="Nenhuma conta aqui"
          description="Cadastre as contas e caixas em que a empresa guarda dinheiro."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="bg-subtle text-left text-xs text-muted">
                  <th scope="col" className={thClass}>
                    Conta
                  </th>
                  <th scope="col" className={thClass}>
                    Tipo
                  </th>
                  <th scope="col" className={`${thClass} text-right`}>
                    Saldo
                  </th>
                  <th scope="col" className={thClass}>
                    Situação
                  </th>
                  <th scope="col" className={thClass}>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {listed.map((account) => (
                  <tr key={account.id} className="border-t border-divider">
                    <td className={tdClass}>
                      <span className="flex items-center gap-2.5">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: account.color }}
                          aria-hidden="true"
                        />
                        <span className="font-semibold text-ink">{account.name}</span>
                        {account.is_default ? <Badge tone="mint">Padrão</Badge> : null}
                      </span>
                      {account.description ? (
                        <span className="mt-0.5 block pl-[22px] text-[13px] text-muted">
                          {account.description}
                        </span>
                      ) : null}
                    </td>
                    <td className={`${tdClass} text-muted`}>{accountKindLabel(account.kind)}</td>
                    <td
                      className={`${tdClass} text-right font-semibold ${account.balance < 0 ? 'text-danger' : 'text-link-hover'}`}
                    >
                      {money(account.balance)}
                    </td>
                    <td className={tdClass}>
                      <Badge tone={account.archived_at ? 'slate' : 'green'}>
                        {account.archived_at ? 'Arquivada' : 'Ativa'}
                      </Badge>
                    </td>
                    <td className={`${tdClass} text-right whitespace-nowrap`}>
                      <div className="flex items-center justify-end gap-1">
                        <RowAction onClick={() => setEditing(account)}>Editar</RowAction>
                        <RowAction
                          onClick={() =>
                            void run(
                              () => setAccountArchived(account.id, account.archived_at == null),
                              'Não foi possível atualizar a conta.',
                            )
                          }
                        >
                          {account.archived_at ? 'Reativar' : 'Arquivar'}
                        </RowAction>
                        <RowAction danger onClick={() => void remove(account)}>
                          Excluir
                        </RowAction>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {editing ? (
        <AccountSheet
          key={editing === 'new' ? 'new' : editing.id}
          orgId={orgId}
          account={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {transferring ? (
        <TransferSheet orgId={orgId} accounts={active} onClose={() => setTransferring(false)} />
      ) : null}
    </div>
  )
}

function AccountSheet({
  orgId,
  account,
  onClose,
}: {
  orgId: string
  account: FinancialAccount | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [values, setValues] = useState<AccountFormValues>({
    name: account?.name ?? '',
    kind: (account?.kind as AccountFormValues['kind']) ?? 'checking',
    opening_balance: '',
    color: account?.color ?? ACCOUNT_COLORS[0],
    description: account?.description ?? '',
    is_default: account?.is_default ?? false,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<FormMessage>(null)
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof AccountFormValues>(key: K, value: AccountFormValues[K]) =>
    setValues((prev) => ({ ...prev, [key]: value }))

  async function save() {
    const parsed = accountSchema.safeParse(values)
    if (!parsed.success) return setErrors(fieldErrors(parsed.error))
    setErrors({})
    setBusy(true)
    setMessage(null)
    try {
      if (account) {
        const { name, kind, color, description, is_default } = parsed.data
        await updateAccount(account.id, { name, kind, color, description, is_default })
      } else {
        await createAccount(orgId, parsed.data)
      }
      await invalidateFinance(queryClient, orgId)
      onClose()
    } catch (err) {
      setMessage({ kind: 'error', text: friendlyError(err, 'Não foi possível salvar a conta.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={account ? 'Editar conta' : 'Nova conta'}
      placement="center"
      fit
      footer={
        <ActionRow>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {busy ? 'Salvando…' : account ? 'Salvar' : 'Criar conta'}
          </Button>
        </ActionRow>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Nome da conta"
            placeholder="Ex.: Caixa Principal, Banco PJ…"
            value={values.name}
            error={errors.name}
            onChange={(e) => set('name', e.target.value)}
          />
          {account ? (
            <TextField
              label="Saldo inicial"
              value={money(account.opening_balance)}
              disabled
              hint="Não muda depois de criada."
            />
          ) : (
            <MoneyField
              label="Saldo inicial"
              hint="Quanto há nela hoje. Não muda depois de criada."
              value={values.opening_balance}
              error={errors.opening_balance}
              onChange={(e) => set('opening_balance', e.target.value)}
            />
          )}
        </div>
        <SelectField
          label="Tipo de conta"
          value={values.kind}
          onChange={(e) => set('kind', e.target.value as AccountFormValues['kind'])}
        >
          {ACCOUNT_KIND_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
        <TextAreaField
          label="Descrição (opcional)"
          placeholder="Para que serve esta conta…"
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
        />
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-label">Cor</span>
          <div role="radiogroup" aria-label="Cor da conta" className="flex flex-wrap gap-2">
            {ACCOUNT_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                role="radio"
                aria-checked={values.color === color}
                aria-label={`Cor ${color}`}
                onClick={() => set('color', color)}
                className={`h-8 w-8 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark ${values.color === color ? 'ring-2 ring-ink ring-offset-2' : ''}`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </div>
        <label className="flex min-h-11 items-center gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={values.is_default}
            onChange={(e) => set('is_default', e.target.checked)}
            className="h-5 w-5 accent-mint-dark"
          />
          Conta padrão (já vem escolhida nos lançamentos)
        </label>
        <Message message={message} />
      </div>
    </Sheet>
  )
}

function TransferSheet({
  orgId,
  accounts,
  onClose,
}: {
  orgId: string
  accounts: FinancialAccount[]
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [values, setValues] = useState<TransferFormValues>({
    from_account_id: accounts.find((a) => a.is_default)?.id ?? '',
    to_account_id: '',
    amount: '',
    occurred_on: todayIso(),
    note: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<FormMessage>(null)
  const [busy, setBusy] = useState(false)
  const set = (key: keyof TransferFormValues, value: string) =>
    setValues((prev) => ({ ...prev, [key]: value }))

  async function save() {
    const parsed = transferSchema.safeParse(values)
    if (!parsed.success) return setErrors(fieldErrors(parsed.error))
    setErrors({})
    setBusy(true)
    setMessage(null)
    try {
      await createTransfer(parsed.data)
      await invalidateFinance(queryClient, orgId)
      onClose()
    } catch (err) {
      setMessage({ kind: 'error', text: friendlyError(err, 'Não foi possível transferir.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Transferir entre contas"
      placement="center"
      fit
      footer={
        <ActionRow>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {busy ? 'Salvando…' : 'Transferir'}
          </Button>
        </ActionRow>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <AccountSelect
            label="De"
            accounts={accounts}
            showBalance
            value={values.from_account_id}
            error={errors.from_account_id}
            onChange={(e) => set('from_account_id', e.target.value)}
          />
          <AccountSelect
            label="Para"
            accounts={accounts}
            showBalance
            value={values.to_account_id}
            error={errors.to_account_id}
            onChange={(e) => set('to_account_id', e.target.value)}
          />
          <MoneyField
            label="Valor"
            value={values.amount}
            error={errors.amount}
            onChange={(e) => set('amount', e.target.value)}
          />
          <TextField
            label="Data"
            type="date"
            value={values.occurred_on}
            error={errors.occurred_on}
            onChange={(e) => set('occurred_on', e.target.value)}
          />
        </div>
        <TextField
          label="Observação (opcional)"
          value={values.note}
          onChange={(e) => set('note', e.target.value)}
        />
        <Message message={message} />
      </div>
    </Sheet>
  )
}
