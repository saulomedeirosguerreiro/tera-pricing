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

/** Maiúsculas, só 0–9 e A–Z (CPF, CNPJ numérico ou alfanumérico, sem pontuação). */
export const normalizeDocument = (value: string | null | undefined) =>
  (value ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '')

/**
 * CNPJ numérico ou alfanumérico (IN RFB 2.229/2024): 12 caracteres 0–9/A–Z + 2 dígitos
 * verificadores numéricos. Cada caractere vale o código ASCII − 48 ("0"–"9" = 0–9, "A" = 17 …
 * "Z" = 42); pesos e módulo 11 iguais aos do CNPJ numérico, que continua válido do mesmo jeito.
 */
export function isValidCnpj(value: string): boolean {
  const cnpj = normalizeDocument(value)
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(cnpj) || allSame(cnpj)) return false
  const check = (length: number) => {
    const weights =
      length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const sum = weights.reduce((acc, weight, i) => acc + (cnpj.charCodeAt(i) - 48) * weight, 0)
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
  }
  return check(12) === Number(cnpj[12]) && check(13) === Number(cnpj[13])
}

/** CPF (11 dígitos) ou CNPJ (numérico ou alfanumérico), com ou sem pontuação. */
export function isValidDocument(value: string): boolean {
  const doc = normalizeDocument(value)
  return /^[0-9]{11}$/.test(doc) ? isValidCpf(doc) : isValidCnpj(doc)
}

/** "529.982.247-25", "11.222.333/0001-81" ou "12.ABC.345/01DE-35"; outro tamanho volta como veio. */
export function formatDocument(value: string | null | undefined): string {
  const d = normalizeDocument(value)
  if (/^[0-9]{11}$/.test(d)) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (d.length === 14)
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
  return value ?? ''
}

/** Aplica os separadores de `pattern` ("#" = caractere) até onde `chars` chega. */
function applyPattern(chars: string, pattern: string): string {
  let out = ''
  let i = 0
  for (const p of pattern) {
    if (i >= chars.length) break
    if (p === '#') out += chars[i++]
    else out += p
  }
  return out
}

/**
 * Máscara de CPF/CNPJ enquanto digita: só números até 11 → CPF; com letra ou mais de 11 → CNPJ
 * (letras em maiúsculas; os 2 últimos, verificadores, só número).
 */
export function maskDocument(value: string): string {
  let chars = normalizeDocument(value).slice(0, 14)
  if (chars.length > 12) chars = chars.slice(0, 12) + chars.slice(12).replace(/\D/g, '')
  const isCpf = /^[0-9]*$/.test(chars) && chars.length <= 11
  return applyPattern(chars, isCpf ? '###.###.###-##' : '##.###.###/####-##')
}

/** Máscara de telefone enquanto digita: "(11) 3888-7777", "(11) 98888-7777", "+55 (11) …". */
export function maskPhone(value: string): string {
  let d = onlyDigits(value).slice(0, 13)
  let prefix = ''
  if (d.length > 11 && d.startsWith('55')) {
    prefix = '+55 '
    d = d.slice(2)
  } else {
    d = d.slice(0, 11)
  }
  if (d.length === 0) return prefix.trim()
  const pattern = d.length <= 10 ? '(##) ####-####' : '(##) #####-####'
  return prefix + applyPattern(d, pattern)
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
