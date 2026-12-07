/** Documentos e telefones brasileiros: validação de CPF/CNPJ e formatação para exibição. */

export const onlyDigits = (value: string | null | undefined) => (value ?? '').replace(/\D/g, '')

const allSame = (digits: string) => /^(\d)\1+$/.test(digits)

export function isValidCpf(value: string): boolean {
  const cpf = onlyDigits(value)
  if (cpf.length !== 11 || allSame(cpf)) return false
  const check = (length: number) => {
    let sum = 0
    for (let i = 0; i < length; i++) sum += Number(cpf[i]) * (length + 1 - i)
    const rest = (sum * 10) % 11
    return rest === 10 ? 0 : rest
  }
  return check(9) === Number(cpf[9]) && check(10) === Number(cpf[10])
}

export function isValidCnpj(value: string): boolean {
  const cnpj = onlyDigits(value)
  if (cnpj.length !== 14 || allSame(cnpj)) return false
  const check = (length: number) => {
    const weights =
      length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const sum = weights.reduce((acc, weight, i) => acc + Number(cnpj[i]) * weight, 0)
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
  }
  return check(12) === Number(cnpj[12]) && check(13) === Number(cnpj[13])
}

/** CPF ou CNPJ válido (aceita com ou sem pontuação). */
export function isValidDocument(value: string): boolean {
  const digits = onlyDigits(value)
  return digits.length === 11 ? isValidCpf(digits) : isValidCnpj(digits)
}

/** "529.982.247-25" ou "11.222.333/0001-81"; outro tamanho volta como veio. */
export function formatDocument(value: string | null | undefined): string {
  const d = onlyDigits(value)
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return value ?? ''
}

/** "(11) 98888-7777" / "(11) 3888-7777"; com 55 na frente, "+55 (11) …". */
export function formatPhone(value: string | null | undefined): string {
  let d = onlyDigits(value)
  let prefix = ''
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) {
    prefix = '+55 '
    d = d.slice(2)
  }
  if (d.length === 11) return `${prefix}(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `${prefix}(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return value ?? ''
}
