// POST /functions/v1/billing-jobs — chamada 1x por dia pelo pg_cron (run_billing_jobs) com o
// header x-jobs-secret. Envia o segundo aviso de fim de teste (testes que terminam em 24 a 48 h).
import { type Interval, secondReminderWindow, trialEndingEmail } from '../_shared/billing.ts'
import { fail, json } from '../_shared/http.ts'
import { admin } from '../_shared/supabase.ts'

function sameSecret(a: string, b: string): boolean {
  if (!b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

type TrialOrg = {
  id: string
  name: string
  plan_interval: Interval | null
  plan_amount: number | null
  card_last4: string | null
  trial_ends_at: string
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return fail(405, 'Método não permitido.')
  const expected = Deno.env.get('BILLING_JOBS_SECRET') ?? ''
  if (!sameSecret(req.headers.get('x-jobs-secret') ?? '', expected)) {
    return fail(401, 'Não autorizado.')
  }

  const { from, to } = secondReminderWindow(new Date())
  const { data, error } = await admin.rpc('billing_trials_ending', {
    p_from: from.toISOString(),
    p_to: to.toISOString(),
  })
  if (error) {
    console.error('billing-jobs', error.message)
    return fail(500, 'Falha ao listar os testes.')
  }

  const appUrl = Deno.env.get('APP_URL') ?? 'https://pricing.terahubs.com.br'
  let queued = 0
  for (const org of (data ?? []) as TrialOrg[]) {
    const email = trialEndingEmail(org, new Date(org.trial_ends_at), appUrl, true)
    const { data: created, error: enqueueError } = await admin.rpc('billing_enqueue_email', {
      p_organization_id: org.id,
      p_kind: 'trial_ending',
      p_dedupe_key: `trial_d6:${org.id}:${org.trial_ends_at}`,
      p_subject: email.subject,
      p_html: email.html,
      p_text: email.text,
    })
    if (enqueueError) console.error('billing-jobs enqueue', org.id, enqueueError.message)
    else if (created) queued++
  }
  return json({ queued })
})
