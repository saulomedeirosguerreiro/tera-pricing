import { describe, expect, it } from 'vitest'
import { sellerSchema } from './sellers'

const base = { name: 'Ana', phone: null, email: null, document: null, pix_key: null, user_id: null }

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
})
