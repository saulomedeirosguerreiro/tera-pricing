import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { FieldShell } from '../../../components/TextField'
import { Icon, type IconName } from '../../../components/icons'

export type AuthFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: ReactNode
  icon: IconName
  error?: string
  hint?: ReactNode
  aside?: ReactNode
  trailing?: ReactNode
  wrapperClassName?: string
}

/** Campo das telas de acesso: ícone à esquerda, 48 px, fonte 16 px no mobile. */
export const AuthField = forwardRef<HTMLInputElement, AuthFieldProps>(function AuthField(
  { label, icon, error, hint, aside, trailing, id, wrapperClassName, className = '', ...input },
  ref,
) {
  const autoId = useId()
  const fieldId = id ?? input.name ?? autoId
  const describedBy = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined
  return (
    <FieldShell
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      aside={aside}
      className={wrapperClassName}
    >
      <div
        className={`flex h-12 items-center short:lg:h-11 gap-2.5 rounded-xl border bg-white px-3.5 text-muted transition focus-within:border-mint-dark focus-within:ring-[3px] focus-within:ring-mint/35 ${
          error ? 'border-bad' : 'border-line'
        }`}
      >
        <Icon name={icon} size={18} />
        <input
          ref={ref}
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-[#8a93a5] lg:text-[15px] ${className}`}
          {...input}
        />
        {trailing}
      </div>
    </FieldShell>
  )
})
