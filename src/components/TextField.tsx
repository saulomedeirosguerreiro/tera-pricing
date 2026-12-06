import type { InputHTMLAttributes } from 'react'

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  error?: string
}

export function TextField({ label, error, id, ...inputProps }: TextFieldProps) {
  const fieldId = id ?? inputProps.name
  return (
    <label className="mb-3 flex flex-col gap-1 text-sm font-medium text-muted" htmlFor={fieldId}>
      {label}
      <input
        id={fieldId}
        className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-mint-dark focus:ring-2 focus:ring-mint"
        {...inputProps}
      />
      {error ? <span className="text-xs font-normal text-bad">{error}</span> : null}
    </label>
  )
}
