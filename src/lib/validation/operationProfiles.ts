import { z } from 'zod'

/**
 * Plain z.number() (not z.coerce.number()): the numeric `<input>`s that use these schemas are
 * registered with `{ valueAsNumber: true }`, which converts the DOM value to a number *before*
 * validation. Using z.coerce here would make each field's Zod input type `unknown` while its
 * output type is `number`, and zodResolver's inferred generic then stops matching the
 * `useForm<OperationProfileInput>()` field-values type (a real TS error, not a lint nit).
 */
export const operationProfileSchema = z.object({
  name: z.string().trim().min(1, 'Informe um nome.'),
  filament_price_kg: z.number().positive('Deve ser maior que zero.'),
  kwh_price: z.number().min(0, 'Não pode ser negativo.'),
  printer_watts: z.number().min(0, 'Não pode ser negativo.'),
  printer_price: z.number().min(0, 'Não pode ser negativo.'),
  printer_life_hours: z.number().positive('Deve ser maior que zero.'),
  maintenance_hour: z.number().min(0, 'Não pode ser negativo.'),
  swap_seconds: z.number().min(0, 'Não pode ser negativo.'),
  machines: z.number().int().min(1, 'Pelo menos 1.'),
  hours_per_day: z.number().positive('Deve ser maior que zero.'),
  labor_rate_hour: z.number().min(0, 'Não pode ser negativo.'),
  plate_setup_min: z.number().min(0, 'Não pode ser negativo.'),
  order_setup_min: z.number().min(0, 'Não pode ser negativo.'),
  fail_rate_pct: z.number().min(0).max(100, 'No máximo 100%.'),
  price_mode: z.enum(['cascade', 'margin']),
  guard_pct: z.number().min(0, 'Não pode ser negativo.'),
  profit_pct: z.number().min(0, 'Não pode ser negativo.'),
  tax_on_top: z.enum(['yes', 'no']),
  margin_pct: z.number().min(0, 'Não pode ser negativo.'),
  tax_pct: z.number().min(0, 'Não pode ser negativo.'),
  fees_pct: z.number().min(0, 'Não pode ser negativo.'),
  commission_pct: z.number().min(0, 'Não pode ser negativo.'),
  round_step: z.number().min(0, 'Não pode ser negativo.'),
  reseller_markup: z.number().positive('Deve ser maior que zero.'),
})
export type OperationProfileInput = z.infer<typeof operationProfileSchema>

export const companySettingsSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome da empresa.'),
  default_model_rate: z.number().min(0, 'Não pode ser negativo.'),
  /** % de comissão do vendedor que entra ao escolher um vendedor numa venda (5–10). */
  default_commission_rate: z
    .number({ error: 'Informe a comissão padrão.' })
    .min(5, 'Mínimo 5%.')
    .max(10, 'Máximo 10%.'),
  quantity_tiers: z.string().trim().min(1, 'Informe ao menos uma quantidade.'),
  doc_cnpj: z.string().trim(),
  doc_phone: z.string().trim(),
  /** Sai nos orçamentos e recebe os lembretes de vencimento (migration 039). */
  doc_email: z
    .string()
    .trim()
    .refine((v) => v === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), 'E-mail inválido.'),
  doc_city: z.string().trim(),
})
export type CompanySettingsInput = z.infer<typeof companySettingsSchema>
