const STEPS = ['Conta', 'E-mail', 'Empresa', 'Pronto'] as const

/** Etapas do cadastro; `current` é o índice (0–3) da etapa ativa. */
export function Stepper({ current }: { current: 0 | 1 | 2 | 3 }) {
  return (
    <ol aria-label="Etapas do cadastro" className="grid w-full grid-cols-4 gap-2">
      {STEPS.map((label, i) => {
        const done = i < current
        const active = i === current
        return (
          <li key={label} aria-current={active ? 'step' : undefined}>
            <span
              className={`block h-1 rounded ${done || active ? 'bg-mint-dark' : 'bg-line-soft'}`}
            />
            <span
              className={`mt-2 block text-[11px] lg:text-xs ${
                active ? 'font-bold text-ink' : done ? 'font-semibold text-link' : 'text-muted'
              }`}
            >
              <span className="hidden lg:inline">{i + 1}. </span>
              {label}
              {done ? <span className="sr-only"> (concluída)</span> : null}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
