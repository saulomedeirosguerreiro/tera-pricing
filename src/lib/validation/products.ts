import { z } from 'zod'

/**
 * Plain z.number() everywhere, never z.coerce.number(): the numeric inputs that use this schema
 * are converted from string to number on the React Hook Form side (`setValueAs`), not by Zod —
 * z.coerce's input type (`unknown`) breaks zodResolver's generic match against
 * `useForm<ProductInput>()`. Nullable fields (`price_per_kg`) are plain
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

export const PRODUCT_KINDS = ['print', 'accessory'] as const
export type ProductKind = (typeof PRODUCT_KINDS)[number]

/** O tipo gerado alarga `products.kind` (CHECK no Postgres) para `string`. */
export function productKind(kind: string | null | undefined): ProductKind {
  return kind === 'accessory' ? 'accessory' : 'print'
}

/**
 * Um produto é impresso (`print`: precificado pelo motor, exige modelo de operação, tempos e
 * filamento) ou acessório/embalagem (`accessory`: só nome e preço de venda fixo). As exigências
 * de cada tipo ficam no superRefine; os campos do outro tipo são ignorados ao salvar
 * (ver productColumns em src/lib/api/products.ts).
 */
export const productSchema = z
  .object({
    kind: z.enum(PRODUCT_KINDS),
    name: z.string().trim().min(1, 'Informe o nome do produto.'),
    operation_profile_id: z.string(),
    slice_time_raw: z.string().trim(),
    prep_time_raw: z.string().trim(),
    color_changes: z.number().int().min(0, 'Não pode ser negativo.'),
    post_processing_min: z.number().min(0, 'Não pode ser negativo.'),
    packaging_cost: z.number().min(0, 'Não pode ser negativo.'),
    sale_price: z.number().min(0, 'Não pode ser negativo.').nullable(),
    filaments: z.array(filamentSchema),
  })
  .superRefine((product, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message })

    if (product.kind === 'accessory') {
      if (product.sale_price == null) issue('sale_price', 'Informe o preço de venda.')
      return
    }
    if (!product.operation_profile_id) {
      issue('operation_profile_id', 'Selecione um modelo de operação.')
    }
    if (!product.slice_time_raw) issue('slice_time_raw', 'Informe o tempo total, ex.: 4h53m.')
    if (!product.prep_time_raw) {
      issue('prep_time_raw', 'Informe o tempo de preparação, ex.: 7m16s.')
    }
    if (product.filaments.length === 0) issue('filaments', 'Adicione ao menos um filamento.')
  })
export type ProductInput = z.infer<typeof productSchema>
