import { z } from 'zod'

export const inviteSchema = z.object({
  email: z.string().trim().min(1, 'Informe o e-mail.').email('E-mail inválido.'),
  role: z.enum(['owner', 'admin', 'operator']),
})
export type InviteInput = z.infer<typeof inviteSchema>

export const brandingSchema = z.object({
  brand_primary_color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Cor inválida (use o formato #RRGGBB).'),
  brand_accent_color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Cor inválida (use o formato #RRGGBB).'),
})
export type BrandingInput = z.infer<typeof brandingSchema>
