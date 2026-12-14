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

/** Só para testes: volta ao estado inicial. */
export function resetAnalyticsForTests() {
  started = false
}
