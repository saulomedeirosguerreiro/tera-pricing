const MAX_RECENT = 5
const keyFor = (orgId: string) => `tera:recentProducts:${orgId}`

/** Últimos produtos adicionados a orçamentos nesta empresa (mais recente primeiro). */
export function readRecentProducts(orgId: string): string[] {
  try {
    const raw = localStorage.getItem(keyFor(orgId))
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string').slice(0, MAX_RECENT)
      : []
  } catch {
    return []
  }
}

export function rememberRecentProduct(orgId: string, productId: string): void {
  const next = [productId, ...readRecentProducts(orgId).filter((id) => id !== productId)].slice(
    0,
    MAX_RECENT,
  )
  try {
    localStorage.setItem(keyFor(orgId), JSON.stringify(next))
  } catch {
    // armazenamento indisponível (modo privado): só não lembra
  }
}

/** Ids na ordem de exibição dos "recentes": itens deste documento primeiro, depois o histórico. */
export function recentProductIds(
  documentProductIds: (string | null)[],
  history: string[],
  limit = MAX_RECENT,
): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const id of [...documentProductIds].reverse().concat(history)) {
    if (!id || seen.has(id)) continue
    seen.add(id)
    result.push(id)
    if (result.length === limit) break
  }
  return result
}
