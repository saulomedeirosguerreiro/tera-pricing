import { describe, expect, it } from 'vitest'
import { buildWhatsappMessage, whatsappPhone, whatsappUrl } from './whatsapp'

const base = {
  orgName: 'Tera',
  docLabel: 'Orçamento',
  number: '2026-007',
  clientName: 'Loja Nerd Mania',
  items: [
    { name: 'Chaveiro', quantity: 250, total: 1050 },
    { name: 'Porta-cartão', quantity: 100, total: 860 },
  ],
  total: 1910,
  validityDays: 15,
  paymentMethods: ['pix', 'Cheque'],
}

describe('buildWhatsappMessage', () => {
  it('inclui cabeçalho, itens, total, validade e pagamento', () => {
    const text = buildWhatsappMessage(base)
    expect(text).toContain('Olá, Loja Nerd Mania! Segue o Orçamento Nº 2026-007 da Tera.')
    expect(text).toContain('• Chaveiro — 250 un —')
    expect(text).toContain('• Porta-cartão — 100 un —')
    expect(text).toMatch(/\*Total: R\$\s1\.910,00\*/)
    expect(text).toContain('Validade: 15 dias')
    expect(text).toContain('Pagamento: Pix, Cheque')
  })

  it('omite validade zerada e pagamento vazio', () => {
    const text = buildWhatsappMessage({ ...base, validityDays: 0, paymentMethods: [] })
    expect(text).not.toContain('Validade')
    expect(text).not.toContain('Pagamento')
  })

  it('mostra o preço original riscado no item com desconto e a linha do desconto do documento', () => {
    const text = buildWhatsappMessage({
      ...base,
      items: [{ name: 'Vaso', quantity: 3, total: 33, listTotal: 36, discount: 'R$ 1,00/un' }],
      discount: { label: '10%', amount: 3.3 },
      total: 29.7,
    })
    expect(text).toMatch(/• Vaso — 3 un — ~R\$\s36,00~ R\$\s33,00 \(−R\$ 1,00\/un\)/)
    expect(text).toMatch(/Desconto \(10%\): −R\$\s3,30\n\*Total: R\$\s29,70\*/)
  })

  it('brinde: valor cheio riscado, "Brinde" e a linha de brindes, sem entrar no total', () => {
    const text = buildWhatsappMessage({
      ...base,
      items: [
        { name: 'Mascote', quantity: 500, total: 6000 },
        { name: 'Caixa presente', quantity: 500, total: 0, listTotal: 2500, gift: true },
      ],
      total: 6000,
    })
    expect(text).toMatch(/• Caixa presente — 500 un — ~R\$\s2\.500,00~ \*Brinde\*/)
    expect(text).toMatch(/Brindes \(cortesia, não cobrado\): R\$\s2\.500,00/)
    expect(text).toMatch(/\*Total: R\$\s6\.000,00\*/)
  })

  it('frete cobrado aparece antes do total; frete grátis vira uma linha própria', () => {
    const charged = buildWhatsappMessage({ ...base, freight: 80, total: 1990 })
    expect(charged).toMatch(/Frete: R\$\s80,00\n\*Total: R\$\s1\.990,00\*/)
    expect(buildWhatsappMessage({ ...base, freight: 'free' })).toContain('Frete grátis\n*Total:')
    expect(buildWhatsappMessage(base)).not.toContain('Frete')
    expect(buildWhatsappMessage({ ...base, freight: 0 })).not.toContain('Frete')
  })

  it('usa o rótulo de pedido', () => {
    expect(buildWhatsappMessage({ ...base, docLabel: 'Pedido' })).toContain('Segue o Pedido Nº')
  })
})

describe('whatsappPhone', () => {
  it('prefixa 55 em número com DDD', () => {
    expect(whatsappPhone('(11) 91234-5678')).toBe('5511912345678')
    expect(whatsappPhone('11 3456-7890')).toBe('551134567890')
  })
  it('mantém número que já começa com 55', () => {
    expect(whatsappPhone('+55 11 91234-5678')).toBe('5511912345678')
    expect(whatsappPhone('55 11 3456-7890')).toBe('551134567890')
  })
  it('rejeita contato sem telefone válido', () => {
    expect(whatsappPhone('maria@loja.com')).toBeNull()
    expect(whatsappPhone('91234-5678')).toBeNull()
    expect(whatsappPhone('')).toBeNull()
  })
})

describe('whatsappUrl', () => {
  it('monta o link com número e texto codificado', () => {
    expect(whatsappUrl('(11) 91234-5678', 'Olá & tudo bem?')).toBe(
      'https://wa.me/5511912345678?text=Ol%C3%A1%20%26%20tudo%20bem%3F',
    )
  })
  it('sem telefone válido usa wa.me sem número', () => {
    expect(whatsappUrl('maria@loja.com', 'oi')).toBe('https://wa.me/?text=oi')
  })
})
