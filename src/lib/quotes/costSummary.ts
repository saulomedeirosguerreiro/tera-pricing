/**
 * Custo, lucro e margem de um orçamento/pedido (painel escuro do resumo, só proprietário/admin).
 *
 * Linhas sem `unit_cost` — acessórios/embalagens e itens digitados — não têm custo cadastrado.
 * Elas saem da receita e do lucro (mesma regra de `marginOf` no dashboard), em vez de entrar com
 * custo zero e inflar a margem como se fossem 100% lucro.
 */
export type CostRow = { quantity: number; total: number; unit_cost: number | null }

export type CostSummary = {
  cost: number
  profit: number
  /** Fração (0.32 = 32%); null quando não há receita com custo conhecido. */
  margin: number | null
  /** Quantos itens ficaram fora por não terem custo. */
  uncostedItems: number
}

/**
 * `subtotal` é itens + modelagem; `total` é o subtotal menos o desconto do documento. O desconto
 * do documento vale para todas as linhas na mesma proporção, então a receita das linhas sem
 * custo que sai da conta é a que sobrou depois dele (total da linha × total/subtotal).
 */
export function costSummary(rows: CostRow[], subtotal: number, total: number): CostSummary {
  const uncosted = rows.filter((row) => row.unit_cost == null)
  const cost = rows.reduce((sum, row) => sum + (row.unit_cost ?? 0) * row.quantity, 0)

  const afterDiscount = subtotal > 0 ? total / subtotal : 1
  const uncostedRevenue = uncosted.reduce((sum, row) => sum + row.total, 0) * afterDiscount
  const revenue = total - uncostedRevenue

  const profit = revenue - cost
  return {
    cost,
    profit,
    margin: revenue > 0 ? profit / revenue : null,
    uncostedItems: uncosted.length,
  }
}
