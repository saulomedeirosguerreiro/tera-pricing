import type { ReactNode } from 'react'
import { Icon } from '../../../components/icons'

type FormHeadingProps = {
  title: string
  description?: ReactNode
  eyebrow?: string
  center?: boolean
}

/** Cabeçalho (h1) dos formulários de acesso. */
export function FormHeading({ title, description, eyebrow, center }: FormHeadingProps) {
  return (
    <div className={center ? 'text-center' : undefined}>
      {eyebrow ? (
        <span className="mb-3.5 inline-flex rounded-full short:mb-2.5 bg-mint-soft px-2.5 py-1 text-xs font-semibold text-link-hover">
          {eyebrow}
        </span>
      ) : null}
      <h1 className="font-display text-[28px] font-bold tracking-tight short:lg:text-[24px]">
        {title}
      </h1>
      {description ? (
        <p className="mt-1.5 text-[15px] leading-normal text-muted lg:text-sm">{description}</p>
      ) : null}
    </div>
  )
}

/** Mensagem de erro de formulário, anunciada a leitores de tela. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="flex items-start gap-2 text-[13px] font-medium text-danger">
      <Icon name="alert" size={16} strokeWidth={2} className="mt-px shrink-0" />
      {message}
    </p>
  )
}

/** Selo circular do estado de sucesso / e-mail enviado. */
export function StatusBadgeIcon({ children, solid }: { children: ReactNode; solid?: boolean }) {
  return (
    <span
      className={`flex size-16 items-center justify-center rounded-full ${
        solid ? 'bg-mint text-ink' : 'bg-mint-soft text-link'
      }`}
    >
      {children}
    </span>
  )
}
