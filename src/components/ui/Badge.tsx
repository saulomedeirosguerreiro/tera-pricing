import type { ReactNode } from 'react'
import { quoteStatusLabel } from '../../lib/quotes/status'
import { Icon } from '../icons'

export type BadgeTone = 'green' | 'blue' | 'gray' | 'orange' | 'red' | 'mint' | 'slate'

const TONES: Record<BadgeTone, string> = {
  green: 'bg-[#dcf7ee] text-[#075c45]',
  blue: 'bg-[#e4ebfb] text-ink-2',
  gray: 'bg-divider text-[#4a5568]',
  orange: 'bg-[#fdeedd] text-[#8a3d0c]',
  red: 'bg-[#fde4e4] text-danger',
  mint: 'bg-mint-soft text-link-hover',
  slate: 'bg-[#dfe3ec] text-ink',
}

export function Badge({
  tone = 'gray',
  children,
  className = '',
}: {
  tone?: BadgeTone
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

const STATUS_TONE: Record<string, BadgeTone> = {
  draft: 'gray',
  sent: 'blue',
  accepted: 'green',
  rejected: 'red',
  expired: 'orange',
  cancelled: 'slate',
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? 'gray'}>{quoteStatusLabel(status)}</Badge>
}

/** Margem como fração (0.32 = 32%): < 25% laranja, 25–34% cinza, ≥ 35% verde. */
export function MarginBadge({ margin }: { margin: number | null | undefined }) {
  if (margin == null || !Number.isFinite(margin)) return <Badge tone="gray">—</Badge>
  const tone: BadgeTone = margin < 0.25 ? 'orange' : margin < 0.35 ? 'blue' : 'green'
  return <Badge tone={tone}>{Math.round(margin * 100)}%</Badge>
}

/** Selo do orçamento/pedido rápido (itens digitados, sem catálogo). */
export function QuickBadge({ className = '' }: { className?: string }) {
  return (
    <Badge tone="orange" className={`gap-0.5 ${className}`}>
      <Icon name="zap" size={11} strokeWidth={2.4} aria-hidden="true" />
      Rápido
    </Badge>
  )
}
