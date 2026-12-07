import { DEFAULT_LEAD_TIME_PARAMS, type LeadTimeParams } from '../../lib/calc/leadTime'

const keyFor = (orgId: string) => `tera:leadTimeParams:${orgId}`

/** Parâmetros da calculadora de prazo salvos no navegador (por empresa); padrões quando não há. */
export function readLeadTimeParams(orgId: string): LeadTimeParams {
  try {
    const raw = localStorage.getItem(keyFor(orgId))
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_LEAD_TIME_PARAMS }
    const saved = parsed as Record<string, unknown>
    const result = { ...DEFAULT_LEAD_TIME_PARAMS }
    for (const key of Object.keys(result) as (keyof LeadTimeParams)[]) {
      const value = saved[key]
      if (typeof value === 'number' && Number.isFinite(value)) result[key] = value
    }
    return result
  } catch {
    return { ...DEFAULT_LEAD_TIME_PARAMS }
  }
}

export function saveLeadTimeParams(orgId: string, params: LeadTimeParams): void {
  try {
    localStorage.setItem(keyFor(orgId), JSON.stringify(params))
  } catch {
    // armazenamento indisponível (modo privado): só não lembra
  }
}
