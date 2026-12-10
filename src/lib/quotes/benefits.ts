import { money } from '../format'
import { discountLabel, giftsValue, isGift, itemDiscountsValue, type Discount } from './discount'

/** Uma linha do cartão "Vantagens" do PDF: rótulo, explicação curta e o valor em destaque. */
export type Benefit = { label: string; detail?: string; value: string }

type BenefitItem = {
  discount_kind: string | null
  discount_value: number | null
  list_total_snapshot: number
  total_snapshot: number
}

/**
 * Brindes e descontos do documento, na ordem em que o cliente os lê. `savings` é quanto ele deixa
 * de pagar ao todo; vale para orçamento e pedido, que fecham a conta do mesmo jeito.
 */
export function quoteBenefits({
  isOrder,
  items,
  docDiscount,
  docDiscountAmount,
  freeFreight = false,
}: {
  /** Só muda o rótulo do desconto do documento: "no pedido" ou "no orçamento". */
  isOrder: boolean
  items: BenefitItem[]
  docDiscount: Discount
  /** Valor que o desconto do documento tira do subtotal (documentDiscountAmount). */
  docDiscountAmount: number
  /** Frete grátis: entra como vantagem, sem valor (não se sabe quanto custaria). */
  freeFreight?: boolean
}): { benefits: Benefit[]; savings: number | null } {
  const gifts = giftsValue(items)
  const giftCount = items.filter(isGift).length
  const itemDiscounts = itemDiscountsValue(items)
  const benefits: Benefit[] = []

  if (gifts > 0) {
    benefits.push({
      label: 'Brindes',
      detail: `${giftCount} ${giftCount === 1 ? 'item' : 'itens'} de cortesia, sem cobrança`,
      value: money(gifts),
    })
  }
  if (itemDiscounts > 0) {
    benefits.push({
      label: 'Desconto nos itens',
      detail: 'Já aplicado nos preços acima',
      value: `-${money(itemDiscounts)}`,
    })
  }
  if (docDiscount && docDiscountAmount > 0) {
    benefits.push({
      label: `Desconto no ${isOrder ? 'pedido' : 'orçamento'}`,
      detail:
        docDiscount.kind === 'percent'
          ? `${discountLabel(docDiscount)} sobre o subtotal`
          : undefined,
      value: `-${money(docDiscountAmount)}`,
    })
  }

  if (freeFreight) {
    benefits.push({ label: 'Frete grátis', detail: 'Entrega sem custo para você', value: 'Grátis' })
  }

  // Só o que tem valor conhecido: o frete grátis não entra na conta.
  const savings = Math.round((gifts + itemDiscounts + docDiscountAmount) * 100) / 100
  return { benefits, savings: savings > 0 ? savings : null }
}
