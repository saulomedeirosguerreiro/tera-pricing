import ReactGA from 'react-ga4'

let started = false

/** Liga o Google Analytics 4 quando há ID de métricas (só em Production, via variável da Vercel).
 *  As trocas de rota da SPA entram pela medição otimizada do GA4 (mudanças de histórico), então
 *  não há page_view manual aqui, o que evita contar a mesma página duas vezes. */
export function initAnalytics(id: string | undefined = import.meta.env.VITE_GA_MEASUREMENT_ID) {
  const measurementId = id?.trim()
  if (!measurementId || started) return false
  ReactGA.initialize(measurementId)
  started = true
  return true
}

type Direction = 'in' | 'out'
type Plan = 'month' | 'year'

/** Catálogo dos eventos do produto. Regras de privacidade (docs/11-analytics.md):
 *  - nenhum identificador (usuário, empresa, cliente) e nenhum texto digitado;
 *  - nada de valores em R$ dos clientes; `value` só na assinatura do Tera (begin_checkout, purchase).
 *  O evento sai depois que a ação deu certo, nunca no clique. */
export type AnalyticsEvents = {
  // Conta
  sign_up: { method: 'email'; via_invite: boolean }
  login: { method: 'email' }
  org_created: undefined
  invite_sent: { role: string }
  invite_accepted: undefined
  // Assinatura do Tera
  begin_checkout: { plan: Plan; value: number; currency: 'BRL' }
  purchase: { plan: Plan; value: number; currency: 'BRL'; trial: boolean }
  paywall_shown: { reason: string }
  // Tour guiado
  tutorial_begin: undefined
  tutorial_complete: undefined
  tutorial_skip: { step: number }
  // Produtos
  product_created: { kind: string; from: 'products' | 'quote' }
  // Orçamentos e pedidos
  quote_created: { mode: 'full' | 'quick'; doc_type: string }
  quote_item_added: { source: 'product' | 'quick' }
  quote_status_changed: { from: string; to: string }
  quote_converted_to_order: { items_count: number }
  quote_pdf_downloaded: { from: 'editor' | 'preview' }
  share: { method: 'whatsapp'; content_type: 'quote' }
  // Vendas e comissões
  sale_created: undefined
  commission_paid: { count: number }
  // Financeiro
  /** bill: conta a pagar/receber (com parcelas); transaction: movimentação avulsa; recurrence: recorrente. */
  finance_entry_created: { direction: Direction; kind: 'bill' | 'transaction' | 'recurrence' }
  finance_entry_settled: { direction: Direction }
  // Cadastros e ajustes
  customer_created: undefined
  seller_created: undefined
  branding_updated: { has_logo: boolean }
  data_exported: { dataset: string }
  // Navegação e ajuda
  search: { results_count: number }
  support_clicked: { from: 'app' | 'login' }
}

export type AnalyticsEvent = keyof AnalyticsEvents

/** Envia um evento do catálogo. Sem GA (local, previews, testes) não faz nada; nunca lança erro. */
export function track<E extends AnalyticsEvent>(
  ...[event, params]: AnalyticsEvents[E] extends undefined ? [E] : [E, AnalyticsEvents[E]]
) {
  if (!started) return
  try {
    ReactGA.event(event, params ?? {})
  } catch {
    // Métrica nunca derruba o produto.
  }
}

export type UserProps = { user_role: string; plan_status: string }
let lastProps = ''

/** Propriedades de usuário (papel e fase da assinatura), para filtrar qualquer relatório no GA. */
export function setUserProps(props: UserProps) {
  if (!started) return
  const key = `${props.user_role}|${props.plan_status}`
  if (key === lastProps) return
  lastProps = key
  try {
    ReactGA.gtag('set', 'user_properties', props)
  } catch {
    // idem
  }
}

/** Só para testes: volta ao estado inicial. */
export function resetAnalyticsForTests() {
  started = false
  lastProps = ''
}
