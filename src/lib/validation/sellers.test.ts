import { describe, expect, it } from 'vitest'
import { sellerSchema } from './sellers'

const base = {
  name: 'Ana',
  phone: null,
  email: null,
  document: null,
  pix_key: null,
  user_id: null,
  default_commission_rate: 7,
}

describe('sellerSchema', () => {
  it('só o nome é obrigatório', () => {
    expect(sellerSchema.safeParse(base).success).toBe(true)
    expect(sellerSchema.safeParse({ ...base, name: '  ' }).success).toBe(false)
  })

  it('guarda CPF/CNPJ e telefone só com os dígitos', () => {
    const parsed = sellerSchema.parse({
      ...base,
      phone: '(11) 98888-7777',
      document: '529.982.247-25',
      email: 'ana@tera.com',
      pix_key: 'ana@pix.com',
    })
    expect(parsed.phone).toBe('11988887777')
    expect(parsed.document).toBe('52998224725')
  })

  it('recusa CPF/CNPJ inválido, e-mail e telefone malformados', () => {
    expect(sellerSchema.safeParse({ ...base, document: '529.982.247-26' }).success).toBe(false)
    expect(sellerSchema.safeParse({ ...base, document: '11.222.333/0001-81' }).success).toBe(true)
    expect(sellerSchema.safeParse({ ...base, email: 'ana@' }).success).toBe(false)
    expect(sellerSchema.safeParse({ ...base, phone: '1234' }).success).toBe(false)
  })

  it('comissão padrão de 5% a 10%', () => {
    expect(sellerSchema.safeParse({ ...base, default_commission_rate: 5 }).success).toBe(true)
    expect(sellerSchema.safeParse({ ...base, default_commission_rate: 10 }).success).toBe(true)
    expect(sellerSchema.safeParse({ ...base, default_commission_rate: 4.5 }).success).toBe(false)
    expect(sellerSchema.safeParse({ ...base, default_commission_rate: 11 }).success).toBe(false)
    expect(sellerSchema.safeParse({ ...base, default_commission_rate: NaN }).success).toBe(false)
  })

  it('aceita CNPJ alfanumérico e guarda sem pontuação, em maiúsculas', () => {
    const parsed = sellerSchema.parse({ ...base, document: '12.abc.345/01de-35' })
    expect(parsed.document).toBe('12ABC34501DE35')
    expect(sellerSchema.safeParse({ ...base, document: '12.ABC.345/01DE-36' }).success).toBe(false)
  })
})
