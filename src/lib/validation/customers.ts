import { z } from 'zod'

/** `contact` is nullable text; the form converts an empty input to `null` via `setValueAs`
 * rather than `z.preprocess`, for the same input/output-type reason documented in products.ts. */
export const customerSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do cliente.'),
  contact: z.string().trim().nullable(),
  /** false = a logo já traz o nome; o PDF não repete o nome ao lado dela. */
  show_name_with_logo: z.boolean(),
})
export type CustomerInput = z.infer<typeof customerSchema>
