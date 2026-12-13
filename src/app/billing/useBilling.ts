import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { canSeeCosts } from '../../components/layout/nav'
import { BillingError, goTo, openBillingPortal, syncBilling } from '../../lib/api/billing'
import { type BillingAccess, billingAccess } from '../../lib/billing/access'
import { friendlyError } from '../../lib/errors'
import { useOrg } from '../../lib/org/OrgProvider'

/** Assinatura da empresa ativa, como a interface precisa dela. */
export function useBilling() {
  const { activeMembership } = useOrg()
  const org = activeMembership?.organization ?? null
  const access: BillingAccess | null = org ? billingAccess(org) : null
  return { org, access, canManage: canSeeCosts(activeMembership?.role) }
}

/**
 * Pergunta a situação ao Stripe e regrava o espelho, depois recarrega o que a tela mostra. É a
 * saída para quando o webhook não chega: sem isso o app fica acreditando numa situação velha —
 * quem pagou continua bloqueado, quem cancelou continua vendo o botão de cancelar.
 */
export function useBillingSync(organizationId: string | undefined) {
  const { refetch } = useOrg()
  const queryClient = useQueryClient()
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sync = useCallback(async () => {
    if (!organizationId) return
    setSyncing(true)
    setError(null)
    try {
      await syncBilling(organizationId)
    } catch (err) {
      setError(
        err instanceof BillingError
          ? err.message
          : friendlyError(err, 'Não foi possível conferir a assinatura agora.'),
      )
    } finally {
      setSyncing(false)
      await refetch()
      await queryClient.invalidateQueries({ queryKey: ['billing', organizationId] })
    }
  }, [organizationId, refetch, queryClient])

  return { sync, syncing, error }
}

/** Abre o portal do Stripe (cartão, plano, cancelamento, faturas). */
export function usePortal(organizationId: string | undefined) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { sync } = useBillingSync(organizationId)

  async function open(flow?: 'cancel') {
    if (!organizationId) return
    setBusy(true)
    setError(null)
    try {
      goTo(await openBillingPortal(organizationId, flow))
    } catch (err) {
      setError(
        err instanceof BillingError
          ? err.message
          : friendlyError(err, 'Não foi possível abrir a assinatura agora.'),
      )
      setBusy(false)
      // O portal recusa quando o espelho está velho (já cancelada, por exemplo). Conferimos no
      // Stripe para a tela parar de oferecer um botão que não tem mais o que fazer.
      await sync()
    }
  }
  return { open, busy, error }
}
