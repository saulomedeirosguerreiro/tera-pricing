import { z } from 'zod'

/**
 * Plain z.number() everywhere, never z.coerce.number(): the numeric inputs that use this schema
 * are converted from string to number on the React Hook Form side (`setValueAs`), not by Zod —
 * z.coerce's input type (`unknown`) breaks zodResolver's generic match against
 * `useForm<ProductInput>()`. Nullable fields (`max_per_plate`, `price_per_kg`) are plain
 * `z.number().positive().nullable()`; the form's `setValueAs` turns an empty input into `null`,
 * never `0` (the original sketch's "0 as null" bug — see docs/01-banco-de-dados.md).
 */
export const filamentSchema = z.object({
  id: z.string().optional(),
  color_hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Cor inválida (use o formato #RRGGBB).'),
  model_grams: z.number().min(0, 'Não pode ser negativo.'),
  support_grams: z.number().min(0, 'Não pode ser negativo.'),
  purge_grams: z.number().min(0, 'Não pode ser negativo.'),
  tower_grams: z.number().min(0, 'Não pode ser negativo.'),
  price_per_kg: z.number().positive('Deve ser maior que zero.').nullable(),
})
export type FilamentInput = z.infer<typeof filamentSchema>

export const productSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do produto.'),
  operation_profile_id: z.string().min(1, 'Selecione um modelo de operação.'),
  units_in_slice: z.number().positive('Deve ser maior que zero.'),
  max_per_plate: z.number().positive('Deve ser maior que zero.').nullable(),
  slice_time_raw: z.string().trim().min(1, 'Informe o tempo total, ex.: 4h53m.'),
  prep_time_raw: z.string().trim().min(1, 'Informe o tempo de preparação, ex.: 7m16s.'),
  color_changes: z.number().int().min(0, 'Não pode ser negativo.'),
  post_processing_min: z.number().min(0, 'Não pode ser negativo.'),
  packaging_cost: z.number().min(0, 'Não pode ser negativo.'),
  filaments: z.array(filamentSchema).min(1, 'Adicione ao menos um filamento.'),
})
export type ProductInput = z.infer<typeof productSchema>
