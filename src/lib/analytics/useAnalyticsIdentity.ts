import { useEffect } from 'react'
import { useOrg } from '../org/OrgProvider'
import { setUserProps } from './ga'

/** Papel e fase da assinatura da empresa ativa como propriedades de usuário do GA.
 *  Sem identificadores: nem o usuário nem a empresa são nomeados. */
export function useAnalyticsIdentity() {
  const { activeMembership } = useOrg()
  const role = activeMembership?.role
  const planStatus = activeMembership?.organization.subscription_status ?? 'none'
  useEffect(() => {
    if (role) setUserProps({ user_role: role, plan_status: planStatus })
  }, [role, planStatus])
}
