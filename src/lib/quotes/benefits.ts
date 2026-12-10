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
 * de pagar ao todo; só existe no pedido, porque o orçamento não mostra total e o desconto de
 * fechamento ainda não virou valor.
 */
export function quoteBenefits({
  isOrder,
  items,
  docDiscount,
  docDiscountAmount,
  freeFreight = false,
}: {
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
  if (isOrder && docDiscount && docDiscountAmount > 0) {
    benefits.push({
      label: 'Desconto no pedido',
      detail:
        docDiscount.kind === 'percent'
          ? `${discountLabel(docDiscount)} sobre o subtotal`
          : undefined,
      value: `-${money(docDiscountAmount)}`,
    })
  }
  // Orçamento não mostra total: o desconto de fechamento aparece como foi combinado (% ou R$).
  if (!isOrder && docDiscount) {
    benefits.push({
      label: 'Desconto no fechamento',
      detail: 'Sobre o total, na confirmação do pedido',
      value: discountLabel(docDiscount),
    })
  }

  if (freeFreight) {
    benefits.push({ label: 'Frete grátis', detail: 'Entrega sem custo para você', value: 'Grátis' })
  }

  // Só o que tem valor conhecido: o frete grátis não entra na conta.
  const savings = Math.round((gifts + itemDiscounts + docDiscountAmount) * 100) / 100
  return { benefits, savings: isOrder && savings > 0 ? savings : null }
}
