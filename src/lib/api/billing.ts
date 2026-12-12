import { FunctionsHttpError } from '@supabase/supabase-js'
import type { Interval } from '../billing/access'
import { supabase } from '../supabase/client'

/** Erro vindo das funções de cobrança: a mensagem já é em português e pode ser mostrada. */
export class BillingError extends Error {}

async function openUrl(fn: string, body: Record<string, unknown>): Promise<string> {
  const result = await supabase.functions.invoke<{ url: string }>(fn, { body })
  const error: unknown = result.error
  const data = result.data
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = (await (error.context as Response).json().catch(() => null)) as {
        error?: string
      } | null
      if (payload?.error) throw new BillingError(payload.error)
    }
    throw error instanceof Error ? error : new Error('Falha ao chamar a função de cobrança.')
  }
  if (!data?.url) throw new BillingError('Não foi possível abrir a cobrança agora.')
  return data.url
}

/**
 * Pede a sincronização da assinatura com o Stripe. Serve de rede de segurança quando o webhook
 * atrasa ou falha: quem pagou não fica esperando um evento que pode não chegar.
 */
export async function syncBilling(organizationId: string): Promise<boolean> {
  const result = await supabase.functions.invoke<{ status: string; hasAccess: boolean }>(
    'billing-sync',
    { body: { organizationId } },
  )
  const error: unknown = result.error
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = (await (error.context as Response).json().catch(() => null)) as {
        error?: string
      } | null
      if (payload?.error) throw new BillingError(payload.error)
    }
    throw error instanceof Error ? error : new Error('Falha ao conferir a assinatura.')
  }
  return result.data?.hasAccess ?? false
}

/** Checkout do Stripe (assinatura só com cartão). Devolve a URL para onde ir. */
export function startCheckout(organizationId: string, interval: Interval): Promise<string> {
  return openUrl('billing-checkout', { organizationId, interval })
}

/**
 * Portal do cliente do Stripe: cartão, mensal/anual, cancelamento e faturas. Com `flow: 'cancel'`
 * a sessão abre direto na tela de cancelamento.
 */
export function openBillingPortal(organizationId: string, flow?: 'cancel'): Promise<string> {
  return openUrl('billing-portal', flow ? { organizationId, flow } : { organizationId })
}

export type BillingStatus = {
  status: string
  exempt: boolean
  has_access: boolean
  plan_interval: Interval | null
  plan_amount: number | null
  trial_ends_at: string | null
  trial_days_left: number | null
  current_period_end: string | null
  cancel_at_period_end: boolean
  next_charge_at: string | null
  next_charge_amount: number | null
  past_due_since: string | null
  card_brand: string | null
  card_last4: string | null
  trial_eligible: boolean
  has_customer: boolean
}

export async function getBillingStatus(organizationId: string): Promise<BillingStatus> {
  const { data, error } = await supabase.rpc('billing_status', {
    p_organization_id: organizationId,
  })
  if (error) throw error
  return data as unknown as BillingStatus
}

/** Leva o navegador para o Stripe (Checkout ou portal). */
export function goTo(url: string) {
  window.location.assign(url)
}
