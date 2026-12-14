import type { ReactNode } from 'react'

/** Título da página (28/700 Space Grotesk), subtítulo e ações à direita. */
export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4" data-tour="page-header">
      <div className="min-w-0">
        <h1 className="font-display text-[22px] font-bold tracking-tight text-ink sm:text-[28px]">
          {title}
        </h1>
        {subtitle ? <p className="mt-1.5 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
    </div>
  )
}

/** Área de conteúdo padrão das páginas do app. */
export function PageBody({
  children,
  width = 'max-w-[1280px]',
}: {
  children: ReactNode
  width?: string
}) {
  return (
    <div
      className={`mx-auto w-full ${width} px-4 pt-5 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-8 sm:pt-7 lg:pb-10`}
    >
      {children}
    </div>
  )
}
