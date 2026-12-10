import { describe, expect, it } from 'vitest'
import { quoteBenefits } from './benefits'

const line = (list: number, total: number, kind: string | null, value: number | null) => ({
  list_total_snapshot: list,
  total_snapshot: total,
  discount_kind: kind,
  discount_value: value,
})
// R$ sai com espaço não separável; normaliza para comparar.
const plain = (text: string) => text.replace(/\s/g, ' ')

const items = [
  line(17990.4, 17990.4, null, null),
  line(2400, 2280, 'percent', 5),
  line(500, 0, 'percent', 100),
]
const percent4 = { kind: 'percent', value: 4 } as const

describe('quoteBenefits', () => {
  it('orçamento: brindes, desconto nos itens e desconto do orçamento em reais', () => {
    const { benefits, savings } = quoteBenefits({
      isOrder: false,
      items,
      docDiscount: percent4,
      docDiscountAmount: 810.82,
    })
    expect(benefits.map((b) => [b.label, plain(b.value)])).toEqual([
      ['Brindes', 'R$ 500,00'],
      ['Desconto nos itens', '-R$ 120,00'],
      ['Desconto no orçamento', '-R$ 810,82'],
    ])
    expect(benefits[0].detail).toBe('1 item de cortesia, sem cobrança')
    expect(benefits[2].detail).toBe('4% sobre o subtotal')
    // O orçamento mostra total, então a economia fecha o cartão igual ao pedido.
    expect(savings).toBe(1430.82)
  })

  it('pedido: desconto do pedido em reais e a economia total somando tudo', () => {
    const { benefits, savings } = quoteBenefits({
      isOrder: true,
      items,
      docDiscount: percent4,
      docDiscountAmount: 810.82,
    })
    const last = benefits[benefits.length - 1]
    expect([last.label, plain(last.value), last.detail]).toEqual([
      'Desconto no pedido',
      '-R$ 810,82',
      '4% sobre o subtotal',
    ])
    expect(savings).toBe(1430.82)
  })

  it('desconto do documento em reais não repete o valor na explicação', () => {
    const { benefits } = quoteBenefits({
      isOrder: true,
      items: [line(100, 100, null, null)],
      docDiscount: { kind: 'amount', value: 50 },
      docDiscountAmount: 50,
    })
    expect(benefits).toHaveLength(1)
    expect(benefits[0].detail).toBeUndefined()
    const quote = quoteBenefits({
      isOrder: false,
      items: [line(100, 100, null, null)],
      docDiscount: { kind: 'amount', value: 50 },
      docDiscountAmount: 50,
    })
    expect([quote.benefits[0].label, plain(quote.benefits[0].value)]).toEqual([
      'Desconto no orçamento',
      '-R$ 50,00',
    ])
    expect(quote.benefits[0].detail).toBeUndefined()
  })

  it('sem brinde nem desconto não há vantagens nem economia', () => {
    for (const isOrder of [true, false]) {
      expect(
        quoteBenefits({
          isOrder,
          items: [line(100, 100, null, null)],
          docDiscount: null,
          docDiscountAmount: 0,
        }),
      ).toEqual({ benefits: [], savings: null })
    }
  })

  it('frete grátis entra como vantagem, sem valor e sem economia total', () => {
    const quote = quoteBenefits({
      isOrder: false,
      items: [line(100, 100, null, null)],
      docDiscount: null,
      docDiscountAmount: 0,
      freeFreight: true,
    })
    expect(quote.benefits).toEqual([
      { label: 'Frete grátis', detail: 'Entrega sem custo para você', value: 'Grátis' },
    ])
    const order = quoteBenefits({
      isOrder: true,
      items: [line(100, 100, null, null)],
      docDiscount: null,
      docDiscountAmount: 0,
      freeFreight: true,
    })
    expect(order.benefits.length).toBe(1)
    // Sem valor conhecido, o pedido não mostra "Economia total R$ 0,00".
    expect(order.savings).toBeNull()
  })

  it('dois brindes ficam no plural', () => {
    const { benefits } = quoteBenefits({
      isOrder: false,
      items: [line(50, 0, 'percent', 100), line(70, 0, 'percent', 100)],
      docDiscount: null,
      docDiscountAmount: 0,
    })
    expect(benefits[0].detail).toBe('2 itens de cortesia, sem cobrança')
  })
})
