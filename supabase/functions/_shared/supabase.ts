import { createClient } from 'npm:@supabase/supabase-js@2.120.0'

// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são injetadas pelo próprio Supabase nas functions.
export const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } },
)

/** Usuário do JWT da requisição (o app manda o token da sessão). */
export async function requestUser(
  req: Request,
): Promise<{ id: string; email: string | null } | null> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data.user) return null
  return { id: data.user.id, email: data.user.email ?? null }
}

/** Dono ou admin da empresa? Nunca confia no organization_id do corpo sem esta checagem. */
export async function isManager(organizationId: string, userId: string): Promise<boolean> {
  const { data, error } = await admin.rpc('billing_is_manager', {
    p_organization_id: organizationId,
    p_user_id: userId,
  })
  if (error) throw new Error(error.message)
  return data === true
}

export type BillingOrg = {
  id: string
  name: string
  email: string | null
  stripe_customer_id: string | null
  stripe_subscription_id: string | null
  status: string
  plan_interval: 'month' | 'year' | null
  plan_amount: number | null
  trial_ends_at: string | null
  current_period_end: string | null
  card_last4: string | null
  exempt: boolean
  trial_eligible: boolean
}

export async function billingOrg(organizationId: string): Promise<BillingOrg | null> {
  const { data, error } = await admin.rpc('billing_org', { p_organization_id: organizationId })
  if (error) throw new Error(error.message)
  return (data as BillingOrg | null) ?? null
}
