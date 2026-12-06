import type { ButtonHTMLAttributes } from 'react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost'
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  const base =
    'rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark'
  const styles =
    variant === 'primary'
      ? 'bg-ink text-white hover:bg-ink-2'
      : 'border border-line bg-white text-ink hover:border-ink-3'
  return <button className={`${base} ${styles} ${className}`} {...props} />
}
