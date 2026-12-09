import type { ReactNode } from 'react'
import { Icon, type IconName } from './icons'

/** Bloco "nada aqui ainda" das telas de lista (Produtos, Clientes, Orçamentos, Painel). */
export function EmptyState({
  title,
  description,
  action,
  icon = 'box',
}: {
  title: string
  description?: string
  action?: ReactNode
  icon?: IconName
}) {
  return (
    <div className="rounded-[14px] border border-dashed border-dash bg-white/60 px-6 py-10 text-center">
      <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-mint-soft text-link">
        <Icon name={icon} size={22} />
      </span>
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      {description ? (
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-4 flex flex-wrap justify-center gap-3">{action}</div> : null}
    </div>
  )
}

/** Bloco "não carregou" — nunca mostra o erro cru (Supabase/Postgres respondem em inglês). */
export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-2 rounded-[14px] border border-[#f3c7c7] bg-[#fdf3f3] p-4 text-sm text-danger"
    >
      <Icon name="alert" size={18} />
      Não foi possível carregar os dados.
      {onRetry ? (
        <button type="button" onClick={onRetry} className="font-semibold underline">
          Tentar de novo
        </button>
      ) : null}
    </div>
  )
}

export function LoadingBlock({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 py-8 text-sm text-muted">
      <span
        className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-mint-dark"
        aria-hidden="true"
      />
      {label}
    </div>
  )
}
