import { useState } from 'react'
import { canSeeCosts } from '../../components/layout/nav'
import { BillingError, goTo, openBillingPortal } from '../../lib/api/billing'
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

/** Abre o portal do Stripe (cartão, plano, cancelamento, faturas). */
export function usePortal(organizationId: string | undefined) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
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
    }
  }
  return { open, busy, error }
}
