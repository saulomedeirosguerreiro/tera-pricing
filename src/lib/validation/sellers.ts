import { z } from 'zod'
import { isValidDocument, normalizeDocument, onlyDigits } from '../br'
import { COMMISSION_MAX, COMMISSION_MIN } from '../quotes/commission'

const optionalText = z.string().trim().nullable()

/**
 * Cadastro de vendedor. Campos opcionais chegam como `null` quando vazios (setValueAs no form,
 * mesmo padrão de customers.ts). Telefone é guardado só com os dígitos; CPF/CNPJ sem pontuação e
 * em maiúsculas (o CNPJ pode ser alfanumérico).
 */
export const sellerSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do vendedor.'),
  phone: optionalText
    .refine((v) => v == null || (onlyDigits(v).length >= 10 && onlyDigits(v).length <= 13), {
      message: 'Telefone com DDD (10 ou 11 dígitos).',
    })
    .transform((v) => (v == null ? null : onlyDigits(v))),
  email: optionalText.refine((v) => v == null || z.email().safeParse(v).success, {
    message: 'E-mail inválido.',
  }),
  document: optionalText
    .refine((v) => v == null || isValidDocument(v), { message: 'CPF ou CNPJ inválido.' })
    .transform((v) => (v == null ? null : normalizeDocument(v))),
  pix_key: optionalText,
  user_id: z.string().nullable(),
  /** % que entra ao escolher este vendedor num pedido (dá para mudar por pedido). */
  default_commission_rate: z
    .number({ error: `Informe de ${COMMISSION_MIN}% a ${COMMISSION_MAX}%.` })
    .min(COMMISSION_MIN, `Mínimo ${COMMISSION_MIN}%.`)
    .max(COMMISSION_MAX, `Máximo ${COMMISSION_MAX}%.`),
})
export type SellerFormValues = z.input<typeof sellerSchema>
export type SellerInput = z.output<typeof sellerSchema>
