export type PasswordStrength = { score: 0 | 1 | 2 | 3 | 4; label: string }

const LABELS = ['', 'fraca', 'razoável', 'boa', 'forte'] as const

/** Heurística simples (tamanho + variedade de caracteres); a regra real de aceite é o schema zod. */
export function passwordStrength(password: string): PasswordStrength {
  if (!password) return { score: 0, label: '' }
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length
  let score = 0
  if (password.length >= 6) score += 1
  if (password.length >= 8) score += 1
  if (classes >= 3) score += 1
  if (password.length >= 12 && classes >= 3) score += 1
  const clamped = score as PasswordStrength['score']
  return { score: clamped, label: LABELS[clamped] }
}
