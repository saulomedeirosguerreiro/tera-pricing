import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'

export const inputClass =
  'h-10 w-full rounded-[9px] border border-line bg-white px-3 text-base text-ink outline-none transition sm:text-sm placeholder:text-[#8a93a5] focus:border-mint-dark focus:ring-[3px] focus:ring-mint/35 disabled:bg-subtle disabled:text-muted aria-[invalid=true]:border-bad'

type FieldShellProps = {
  id: string
  label: ReactNode
  hint?: ReactNode
  error?: string
  aside?: ReactNode
  className?: string
  children: ReactNode
}

/** Rótulo + controle + dica/erro, no padrão de formulário do redesign. */
export function FieldShell({
  id,
  label,
  hint,
  error,
  aside,
  className = '',
  children,
}: FieldShellProps) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-medium text-label">
          {label}
        </label>
        {aside}
      </div>
      {children}
      {error ? (
        <span id={`${id}-error`} className="text-xs text-bad">
          {error}
        </span>
      ) : hint ? (
        <span id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </span>
      ) : null}
    </div>
  )
}

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: ReactNode
  error?: string
  hint?: ReactNode
  aside?: ReactNode
  wrapperClassName?: string
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, error, hint, aside, id, wrapperClassName = '', className = '', ...inputProps },
  ref,
) {
  const autoId = useId()
  const fieldId = id ?? inputProps.name ?? autoId
  return (
    <FieldShell
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      aside={aside}
      className={wrapperClassName}
    >
      <input
        ref={ref}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
        className={`${inputClass} ${className}`}
        {...inputProps}
      />
    </FieldShell>
  )
})

type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: ReactNode
  error?: string
  hint?: ReactNode
  wrapperClassName?: string
}

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { label, error, hint, id, wrapperClassName = '', className = '', children, ...selectProps },
  ref,
) {
  const autoId = useId()
  const fieldId = id ?? selectProps.name ?? autoId
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} className={wrapperClassName}>
      <select
        ref={ref}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        className={`${inputClass} ${className}`}
        {...selectProps}
      >
        {children}
      </select>
    </FieldShell>
  )
})

type TextAreaFieldProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: ReactNode
  error?: string
  hint?: ReactNode
  wrapperClassName?: string
}

export const TextAreaField = forwardRef<HTMLTextAreaElement, TextAreaFieldProps>(
  function TextAreaField(
    { label, error, hint, id, wrapperClassName = '', className = '', ...props },
    ref,
  ) {
    const autoId = useId()
    const fieldId = id ?? props.name ?? autoId
    return (
      <FieldShell id={fieldId} label={label} hint={hint} error={error} className={wrapperClassName}>
        <textarea
          ref={ref}
          id={fieldId}
          rows={3}
          className={`${inputClass} h-auto py-2 ${className}`}
          {...props}
        />
      </FieldShell>
    )
  },
)
