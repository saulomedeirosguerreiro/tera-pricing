import { z } from 'zod'
import { COMMISSION_MAX, COMMISSION_MIN } from '../quotes/commission'

/**
 * Covers every quotes column the UI edits directly (header/conditions/modeling — see
 * docs/esboco-original.html renderQuote()). customer_id/client_name_snapshot are handled outside
 * this schema (see QuoteFormPage): picking an existing customer or creating one inline is a
 * selection flow, not a plain field, so it is validated by hand before submit.
 *
 * Plain z.number()/z.enum(), never z.coerce: numeric/boolean conversion happens on the React Hook
 * Form side via setValueAs, same reasoning as products.ts/operationProfiles.ts.
 */
export const quoteFormSchema = z
  .object({
    doc_type: z.enum(['quote', 'order']),
    client_contact: z.string().trim(),
    validity_days: z.number().int().min(0, 'Não pode ser negativo.'),
    payment_terms: z.string().trim(),
    delivery_terms: z.string().trim(),
    notes: z.string().trim(),
    show_images: z.boolean(),
    modeling_on: z.boolean(),
    modeling_mode: z.enum(['hours', 'fixed']),
    modeling_hours: z.number().min(0, 'Não pode ser negativo.'),
    modeling_rate: z.number().positive('Deve ser maior que zero.').nullable(),
    modeling_fixed: z.number().min(0, 'Não pode ser negativo.'),
    modeling_days: z.number().min(0, 'Não pode ser negativo.'),
    modeling_desc: z.string().trim(),
    /** Open set (presets + free-form custom labels) — see src/lib/quotes/paymentMethods.ts. */
    payment_methods: z.array(z.string().trim().min(1)).max(10, 'No máximo 10 formas de pagamento.'),
    /** Desconto do documento (itens + modelagem). null/null = sem desconto. */
    discount_kind: z.enum(['percent', 'amount']).nullable(),
    discount_value: z.number().min(0, 'Não pode ser negativo.').nullable(),
    /** Frete: a combinar, grátis ou cobrado. O valor só existe (e é obrigatório) no cobrado. */
    freight_mode: z.enum(['tbd', 'free', 'charged']),
    freight_value: z.number().min(0, 'Não pode ser negativo.').nullable(),
    /** Prazo de entrega (dias úteis), digitado à mão. null = não exibe. Sem prazo mínimo. */
    delivery_days: z
      .number()
      .int('Use um número inteiro.')
      .positive('Deve ser maior que zero.')
      .nullable(),
    /** Possui arte? Só muda o texto quando há prazo. */
    has_artwork: z.boolean(),
    /** Vendedor responsável: sempre opcional. A comissão (%) só existe com vendedor. */
    seller_id: z.string().nullable(),
    commission_rate: z
      .number()
      .min(COMMISSION_MIN, `Mínimo ${COMMISSION_MIN}%.`)
      .max(COMMISSION_MAX, `Máximo ${COMMISSION_MAX}%.`)
      .nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.seller_id != null && value.commission_rate == null) {
      ctx.addIssue({
        code: 'custom',
        path: ['commission_rate'],
        message: `Informe a comissão (${COMMISSION_MIN}% a ${COMMISSION_MAX}%).`,
      })
    }
    if (value.freight_mode === 'charged' && !((value.freight_value ?? 0) > 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['freight_value'],
        message: 'Informe o valor do frete.',
      })
    }
    // Tipo escolhido sem valor = sem desconto (o editor salva null/null).
    if (value.discount_kind == null || value.discount_value == null) return
    if (value.discount_kind === 'percent' && value.discount_value > 100) {
      ctx.addIssue({ code: 'custom', path: ['discount_value'], message: 'Máximo 100%.' })
    }
  })
export type QuoteFormInput = z.infer<typeof quoteFormSchema>

/** Validated by hand (not part of quoteFormSchema) wherever a customer is picked or created inline. */
export const newCustomerNameSchema = z.string().trim().min(1, 'Informe o nome do cliente.')

/** New-item form: product + quantity, submitted to add_quote_item(). */
export const addItemSchema = z.object({
  product_id: z.string().min(1, 'Selecione um produto.'),
  quantity: z.number().positive('Deve ser maior que zero.'),
})
export type AddItemInput = z.infer<typeof addItemSchema>

/** Linha do orçamento rápido (QuickItemsEditor): valores já convertidos de texto para número. */
export const quickItemSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do item.'),
  unitPrice: z.number({ error: 'Informe o preço.' }).min(0, 'Não pode ser negativo.'),
  quantity: z
    .number({ error: 'Informe a quantidade.' })
    .int('Use um número inteiro.')
    .positive('Deve ser maior que zero.'),
})
export type QuickItemInput = z.infer<typeof quickItemSchema>
