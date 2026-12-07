import type { ReactNode } from 'react'

export function Delta({
  value,
  suffix = '%',
  invert = false,
}: {
  value: number | null
  suffix?: string
  invert?: boolean
}) {
  if (value == null || !Number.isFinite(value))
    return <span className="text-xs text-muted">sem base anterior</span>
  const up = value >= 0
  const good = invert ? !up : up
  const text = `${up ? '▲' : '▼'} ${Math.abs(value).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${suffix}`
  return (
    <span className={`text-xs font-semibold ${good ? 'text-link' : 'text-warn-dark'}`}>{text}</span>
  )
}

export function KpiCard({
  label,
  value,
  footer,
  dark = false,
  children,
}: {
  label: string
  value: ReactNode
  footer?: ReactNode
  dark?: boolean
  children?: ReactNode
}) {
  return (
    <div
      className={`rounded-[14px] px-5 py-[18px] ${dark ? 'bg-ink text-white' : 'border border-line-soft bg-white'}`}
    >
      <p className={`text-[13px] font-medium ${dark ? 'text-on-dark' : 'text-muted'}`}>{label}</p>
      <p
        className={`mt-2 font-display text-[28px] font-bold leading-tight tracking-tight ${dark ? 'text-white' : 'text-ink'}`}
      >
        {value}
      </p>
      {footer ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">{footer}</div>
      ) : null}
      {children}
    </div>
  )
}
