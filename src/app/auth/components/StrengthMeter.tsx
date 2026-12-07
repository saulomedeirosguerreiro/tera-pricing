import { passwordStrength } from './passwordStrength'

const BAR = ['', 'bg-bad', 'bg-warn', 'bg-mint-dark', 'bg-mint-dark'] as const
const TEXT = ['', 'text-bad', 'text-warn-dark', 'text-link', 'text-link'] as const

/** Medidor de força com 4 segmentos e texto (a cor nunca é o único sinal). */
export function StrengthMeter({ password }: { password: string }) {
  const { score, label } = passwordStrength(password)
  return (
    <div>
      <div className="grid grid-cols-4 gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={`h-1 rounded ${i <= score ? BAR[score] : 'bg-line-soft'} transition-colors`}
          />
        ))}
      </div>
      <p aria-live="polite" className={`mt-1.5 min-h-4 text-xs font-semibold ${TEXT[score]}`}>
        {label ? `Força da senha: ${label}` : ''}
      </p>
    </div>
  )
}
