import type { ReactNode } from 'react'

/** Consistent "nothing here yet" block for list screens (Produtos, Clientes, Orçamentos, Painel). */
export function EmptyState({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-card/50 p-8 text-center">
      <p className="text-sm text-muted">{title}</p>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  )
}

/** Consistent "could not load" block — never shows the raw query error, just a generic pt-BR
 * message, since Supabase/Postgres errors come back in English. */
export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-bad/30 bg-bad/5 p-4 text-sm text-bad">
      Não foi possível carregar os dados.
      {onRetry ? (
        <button type="button" onClick={onRetry} className="ml-2 font-medium underline">
          Tentar de novo
        </button>
      ) : null}
    </div>
  )
}
