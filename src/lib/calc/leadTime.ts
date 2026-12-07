/**
 * Estimativa de prazo de entrega (calculadora de prazo). Só uma estimativa para o cliente —
 * independente do motor de preço e dos modelos de operação; os parâmetros vêm da própria tela.
 *
 *   diasImpressão = ceil(peças × horasPorPeça × (1 + falha%) ÷ (impressoras × horasPorDia))
 *   prazo         = diasImpressão + fila + acabamento + envio   (dias úteis)
 *   faixa         = prazo … ceil(prazo × (1 + faixa%))
 */
export interface LeadTimeParams {
  printers: number
  hoursPerDay: number
  failRatePct: number
  queueDays: number
  finishingDays: number
  shippingDays: number
  rangePct: number
}

export interface LeadTimeResult {
  printDays: number
  businessDays: number
  maxBusinessDays: number
  /** Datas estimadas de entrega (início e fim da faixa), pulando sábados e domingos. */
  from: Date
  to: Date
}

export const DEFAULT_LEAD_TIME_PARAMS: LeadTimeParams = {
  printers: 1,
  hoursPerDay: 16,
  failRatePct: 20,
  queueDays: 3,
  finishingDays: 1,
  shippingDays: 4,
  rangePct: 20,
}

const positive = (n: number) => Number.isFinite(n) && n > 0
const nonNegative = (n: number) => Number.isFinite(n) && n >= 0
// Evita que erro de ponto flutuante (ex.: 15.000000000000002) suba um dia inteiro.
const ceilSafe = (n: number) => Math.ceil(Math.round(n * 1e9) / 1e9)

/** Soma `days` dias úteis a partir de `from` (não conta o próprio dia; pula sábado e domingo). */
export function addBusinessDays(from: Date, days: number): Date {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  let remaining = Math.max(0, Math.floor(days))
  while (remaining > 0) {
    date.setDate(date.getDate() + 1)
    const weekday = date.getDay()
    if (weekday !== 0 && weekday !== 6) remaining--
  }
  return date
}

/** null quando alguma entrada não permite calcular (zero, negativo ou vazio). */
export function leadTime(
  pieces: number,
  hoursPerPiece: number,
  params: LeadTimeParams,
  today: Date = new Date(),
): LeadTimeResult | null {
  const { printers, hoursPerDay, failRatePct, queueDays, finishingDays, shippingDays, rangePct } =
    params
  if (![pieces, hoursPerPiece, printers, hoursPerDay].every(positive)) return null
  if (![failRatePct, queueDays, finishingDays, shippingDays, rangePct].every(nonNegative)) {
    return null
  }

  const printHours = pieces * hoursPerPiece * (1 + failRatePct / 100)
  const printDays = ceilSafe(printHours / (printers * hoursPerDay))
  const businessDays =
    printDays + ceilSafe(queueDays) + ceilSafe(finishingDays) + ceilSafe(shippingDays)
  const maxBusinessDays = ceilSafe(businessDays * (1 + rangePct / 100))

  return {
    printDays,
    businessDays,
    maxBusinessDays,
    from: addBusinessDays(today, businessDays),
    to: addBusinessDays(today, maxBusinessDays),
  }
}
