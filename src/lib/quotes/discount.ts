import { money } from '../format'

/**
 * Descontos do orçamento/pedido. Espelha a regra do banco (_apply_item_discount, migration
 * 20261207000021): no item, 'percent' é % do preço da unidade e 'amount' é R$ por unidade; no
 * documento, 'percent' é % do subtotal (itens + modelagem) e 'amount' é R$, limitado ao subtotal.
 */
export type DiscountKind = 'percent' | 'amount'
export type Discount = { kind: DiscountKind; value: number } | null

const round2 = (value: number) => Math.round(value * 100) / 100

/** Lê o par (kind, value) do banco; qualquer coisa incompleta ou zerada vira "sem desconto". */
export function toDiscount(
  kind: string | null | undefined,
  value: number | null | undefined,
): Discount {
  if ((kind !== 'percent' && kind !== 'amount') || value == null || !Number.isFinite(value)) {
    return null
  }
  return value > 0 ? { kind, value } : null
}

/** Preço da unidade depois do desconto do item (nunca negativo). */
export function discountedUnit(unitPrice: number, discount: Discount): number {
  if (!discount) return unitPrice
  const value =
    discount.kind === 'percent'
      ? unitPrice * (1 - discount.value / 100)
      : unitPrice - discount.value
  return Math.max(0, value)
}

/** Total da linha com desconto, igual ao que o banco grava em total_snapshot. */
export function discountedLineTotal(
  listTotal: number,
  quantity: number,
  discount: Discount,
): number {
  if (!discount) return listTotal
  const value =
    discount.kind === 'percent'
      ? listTotal * (1 - discount.value / 100)
      : listTotal - discount.value * quantity
  return Math.max(0, round2(value))
}

/** Quanto o desconto do documento tira do subtotal (limitado ao subtotal). */
export function documentDiscountAmount(subtotal: number, discount: Discount): number {
  if (!discount || subtotal <= 0) return 0
  const value =
    discount.kind === 'percent' ? round2(subtotal * (discount.value / 100)) : discount.value
  return Math.min(subtotal, Math.max(0, value))
}

/** "5%" ou "R$ 1,00" — para chips e linhas de resumo. */
export function discountLabel(discount: NonNullable<Discount>): string {
  if (discount.kind === 'percent') {
    return `${discount.value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`
  }
  return money(discount.value)
}

/** Validação do desconto do item antes de chamar a API; null = ok. */
export function itemDiscountError(
  unitPrice: number,
  discount: NonNullable<Discount>,
): string | null {
  if (!Number.isFinite(discount.value) || discount.value < 0) return 'Informe um valor válido.'
  if (discount.kind === 'percent' && discount.value > 100) return 'Máximo 100%.'
  if (discount.kind === 'amount' && discount.value > unitPrice + 0.005) {
    return `O desconto passa do preço da unidade (${money(unitPrice)}).`
  }
  return null
}

type GiftFields = {
  discount_kind: string | null
  discount_value: number | null
  list_total_snapshot: number
}

/**
 * Brinde: item com desconto de 100%. O valor cheio continua em list_total_snapshot (aparece
 * riscado na tela, no PDF e no WhatsApp), mas total_snapshot é zero — então ele fica fora do
 * total do documento, da venda e da comissão sem nenhuma regra extra no banco.
 */
export function isGift(item: Pick<GiftFields, 'discount_kind' | 'discount_value'>): boolean {
  return item.discount_kind === 'percent' && item.discount_value === 100
}

/** Soma do valor cheio dos brindes: quanto o cliente está ganhando sem pagar. */
export function giftsValue(items: GiftFields[]): number {
  const sum = items.reduce((acc, item) => acc + (isGift(item) ? item.list_total_snapshot : 0), 0)
  return round2(sum)
}

/**
 * Quanto os descontos dados nos itens tiram do valor de lista. Brinde fica de fora: ele é contado
 * em giftsValue, e somar os dois contaria o mesmo valor duas vezes.
 */
export function itemDiscountsValue(items: (GiftFields & { total_snapshot: number })[]): number {
  const sum = items.reduce(
    (acc, item) =>
      acc + (isGift(item) ? 0 : Math.max(0, item.list_total_snapshot - item.total_snapshot)),
    0,
  )
  return round2(sum)
}

export const GIFT_DISCOUNT = { kind: 'percent', value: 100 } as const

/** Preço "de lista" da unidade de um item (antes do desconto do item). */
export function listUnitPrice(item: { list_total_snapshot: number; quantity: number }): number {
  return item.list_total_snapshot / item.quantity
}
