type Option<T extends string> = { value: T; label: string }

type SegmentedProps<T extends string> = {
  label: string
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
  tone?: 'dark' | 'light' | 'mint'
  size?: 'md' | 'lg'
  className?: string
}

/**
 * Controle segmentado (radiogroup). "dark": ativo navy sobre trilho branco; "light": ativo branco
 * com sombra sobre trilho gelo; "mint": ativo menta, para fundos escuros.
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  tone = 'dark',
  size = 'md',
  className = '',
}: SegmentedProps<T>) {
  const track =
    tone === 'light'
      ? 'bg-ice border border-line-soft'
      : tone === 'mint'
        ? 'bg-white/10'
        : 'bg-white border border-line-soft'
  const height = size === 'lg' ? 'h-11' : 'h-8'
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`inline-flex gap-0.5 rounded-[10px] p-1 ${track} ${className}`}
    >
      {options.map((option) => {
        const active = option.value === value
        const activeClass =
          tone === 'light'
            ? 'bg-white text-ink font-semibold shadow-[0_1px_2px_rgba(10,22,51,.12)]'
            : tone === 'mint'
              ? 'bg-mint text-ink font-bold'
              : 'bg-ink text-white font-semibold'
        const idleClass =
          tone === 'mint' ? 'text-on-dark hover:text-white' : 'text-muted hover:text-ink'
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={`${height} flex-1 whitespace-nowrap rounded-[7px] px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-mint-dark ${active ? activeClass : idleClass}`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
