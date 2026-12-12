import type { ButtonHTMLAttributes } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'accent' | 'danger' | 'plain'
export type ButtonSize = 'sm' | 'md' | 'lg'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-white hover:bg-ink-2 font-semibold',
  secondary:
    'border border-line-soft bg-white text-ink hover:border-dash hover:bg-subtle font-medium',
  // "ghost" é o nome legado de "secondary" — mantido para as telas que já o usam.
  ghost: 'border border-line-soft bg-white text-ink hover:border-dash hover:bg-subtle font-medium',
  accent: 'bg-mint text-ink hover:bg-[#5cedc3] font-bold',
  danger: 'border border-[#f3c7c7] bg-white text-danger hover:bg-[#fdf3f3] font-semibold',
  plain: 'text-link hover:text-link-hover font-semibold',
}

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 rounded-lg px-3 text-[13px]',
  md: 'h-10 rounded-[10px] px-4 text-sm',
  lg: 'h-[52px] rounded-xl px-5 text-[15px]',
}

const BASE =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark'

/** As classes do botão, para quando a ação é um link de verdade (`<Link to=…>`). */
export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md') {
  return `${BASE} ${SIZES[size]} ${VARIANTS[variant]}`
}

/** Botão do redesign. Ícones vão como filhos (o gap já está aplicado). */
export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...props} />
}
