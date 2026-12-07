import type { HTMLAttributes, ReactNode } from 'react'

export function Card({ className = '', ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={`rounded-[14px] border border-line-soft bg-white ${className}`}
      {...props}
    />
  )
}

/** Cabeçalho de card: título 15/600, subtítulo opcional e ação à direita. */
export function CardHeader({
  title,
  subtitle,
  action,
  as: Tag = 'h2',
}: {
  title: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
  as?: 'h2' | 'h3'
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <Tag className="text-[15px] font-semibold text-ink">{title}</Tag>
        {subtitle ? <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}
