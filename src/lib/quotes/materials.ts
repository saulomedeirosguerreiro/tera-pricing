/**
 * Resumo interno de materiais do pedido: quanto filamento de cada cor a produção consome e
 * quantos rolos comprar. Usa o consumo por peça já cadastrado no produto (o mesmo do cálculo de
 * preço: peça + suporte + purga + torre) — nunca vai para o PDF nem para o cliente.
 */
export const ROLL_GRAMS = 1000

export type MaterialItem = { product_id: string | null; quantity: number }
export type MaterialFilament = {
  product_id: string
  color_hex: string
  model_grams: number
  support_grams: number
  purge_grams: number
  tower_grams: number
}

export type ColorMaterial = { color: string; grams: number; rolls: number }

export type MaterialSummary = {
  colors: ColorMaterial[]
  totalGrams: number
  totalRolls: number
  /** Itens sem produto (avulsos/rápidos) ou cujo produto não tem filamento cadastrado. */
  missingItems: number
}

/** Centésimos de grama: tira o ruído de ponto flutuante (39,38 × 50 = 1969,0000000002). */
const clean = (grams: number) => Math.round(grams * 100) / 100

/** Rolos de 1 kg para cobrir `grams`, sempre para cima. */
export function rollsFor(grams: number): number {
  const g = clean(grams)
  return g > 0 ? Math.ceil(g / ROLL_GRAMS) : 0
}

/** Quantidade da simulação no produto: inteiro ≥ 1; qualquer outra coisa vira 1. */
export function simQuantity(raw: string): number {
  const n = Math.floor(Number(raw))
  return Number.isFinite(n) && n >= 1 ? n : 1
}

export function materialSummary(
  items: MaterialItem[],
  filaments: MaterialFilament[],
): MaterialSummary {
  const byProduct = new Map<string, MaterialFilament[]>()
  for (const f of filaments) {
    byProduct.set(f.product_id, [...(byProduct.get(f.product_id) ?? []), f])
  }

  const grams = new Map<string, number>()
  let missingItems = 0
  for (const item of items) {
    const own = item.product_id ? byProduct.get(item.product_id) : undefined
    const perUnit = (own ?? []).map((f) => ({
      color: f.color_hex.toUpperCase(),
      grams: f.model_grams + f.support_grams + f.purge_grams + f.tower_grams,
    }))
    if (perUnit.every((f) => f.grams <= 0)) {
      missingItems++
      continue
    }
    for (const f of perUnit) {
      grams.set(f.color, (grams.get(f.color) ?? 0) + f.grams * item.quantity)
    }
  }

  const colors = [...grams.entries()]
    .map(([color, g]) => ({ color, grams: clean(g), rolls: rollsFor(g) }))
    .filter((c) => c.grams > 0)
    .sort((a, b) => b.grams - a.grams || a.color.localeCompare(b.color))

  return {
    colors,
    totalGrams: clean(colors.reduce((sum, c) => sum + c.grams, 0)),
    totalRolls: colors.reduce((sum, c) => sum + c.rolls, 0),
    missingItems,
  }
}
