type ComingSoonProps = {
  title: string
  phase: string
}

/** Placeholder de tela ainda não implementada, usado só pelo scaffold da Fase 2a. */
export function ComingSoon({ title, phase }: ComingSoonProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-2 bg-ice px-6 text-center">
      <h1 className="font-display text-2xl font-bold text-ink">{title}</h1>
      <p className="text-sm text-muted">Em construção — {phase}</p>
    </div>
  )
}
