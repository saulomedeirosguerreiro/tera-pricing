/**
 * Cores dos gráficos do financeiro. Entradas e saídas são identidade (não "bom" e "ruim"): azul e
 * laranja, par conferido para daltonismo; vermelho e verde ficam reservados para avisos.
 */
export const SERIES = {
  inflow: '#257de0',
  outflow: '#f47230',
  balance: '#257de0',
} as const

export const CHART = {
  grid: '#eef1f6',
  axis: '#5b6577',
  cursor: '#f4f6fa',
  critical: '#dc3c3d',
} as const

const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })

/** Rótulo curto de eixo: "1,2 mil". */
export function compactMoney(value: number): string {
  return compact.format(value)
}
