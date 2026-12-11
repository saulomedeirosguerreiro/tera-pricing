import { useQuery } from '@tanstack/react-query'
import { financeKeys, listAccounts, listCategories } from '../../lib/api/finance'
import { useOrg } from '../../lib/org/OrgProvider'
import { periodRange, type PeriodKey } from '../../lib/quotes/commissionReport'
import { PAYMENT_METHOD_PRESETS } from '../../lib/quotes/paymentMethods'

/** Contas e categorias da empresa: quase toda tela do financeiro precisa das duas. */
export function useFinanceLookups(orgId: string | undefined) {
  const accounts = useQuery({
    queryKey: financeKeys.accounts(orgId),
    queryFn: () => listAccounts(orgId!),
    enabled: !!orgId,
  })
  const categories = useQuery({
    queryKey: financeKeys.categories(orgId),
    queryFn: () => listCategories(orgId!),
    enabled: !!orgId,
  })
  return { accounts, categories }
}

/** Contas ativas (para escolher de onde sai um pagamento); vazio para quem não é dono/admin. */
export function useActiveAccounts(orgId: string | undefined, enabled: boolean) {
  const query = useQuery({
    queryKey: financeKeys.accounts(orgId),
    queryFn: () => listAccounts(orgId!),
    enabled: !!orgId && enabled,
  })
  return (query.data ?? []).filter((account) => account.archived_at == null)
}

/** Nome da empresa ativa, para o cabeçalho dos relatórios exportados. */
export function useCompanyName(): string {
  return useOrg().activeMembership?.organization?.name ?? ''
}

/** Número -> texto do campo ("840,00"). */
export function moneyText(value: number): string {
  return value.toFixed(2).replace('.', ',')
}

export function methodLabel(value: string | null): string {
  if (!value) return '—'
  if (value === 'cash') return 'Dinheiro'
  return PAYMENT_METHOD_PRESETS.find((preset) => preset.key === value)?.label ?? value
}

export type FormMessage = { kind: 'ok' | 'error'; text: string } | null

export type FinancePeriod = PeriodKey | 'all'
export type PeriodState = { key: FinancePeriod; custom: { from: string; to: string } }

export const PERIOD_OPTIONS: { value: FinancePeriod; label: string }[] = [
  { value: 'this-month', label: 'Este mês' },
  { value: 'last-month', label: 'Mês passado' },
  { value: 'this-year', label: 'Este ano' },
  { value: 'all', label: 'Tudo' },
  { value: 'custom', label: 'Período' },
]

/** Etiqueta do período quando ele não é o padrão (este mês); null no padrão. */
export function periodChip(state: PeriodState): string | null {
  if (state.key === 'this-month') return null
  return PERIOD_OPTIONS.find((option) => option.value === state.key)?.label ?? null
}

export function initialPeriod(): PeriodState {
  return { key: 'this-month', custom: periodRange('this-month') }
}

/** Intervalo inclusivo, ou null para "Tudo". */
export function rangeOf(state: PeriodState): { from: string; to: string } | null {
  if (state.key === 'all') return null
  return state.key === 'custom' ? state.custom : periodRange(state.key)
}

export function inRange(day: string, range: { from: string; to: string } | null): boolean {
  return range == null || (day >= range.from && day <= range.to)
}

export const thClass = 'px-3 py-[11px] font-semibold first:pl-5 last:pr-5'
export const tdClass = 'px-3 py-3 first:pl-5 last:pr-5'
