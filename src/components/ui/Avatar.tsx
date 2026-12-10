import { useState } from 'react'
import { initials } from '../../lib/text'

const PALETTE = ['#22305a', '#0b7a5c', '#4a5a85', '#8a3d0c', '#5b3fa0', '#075c45']

function colorFor(name: string): string {
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return PALETTE[hash % PALETTE.length]
}

/** Avatar com foto ou iniciais. `variant="soft"` usa fundo cinza e texto navy. */
export function Avatar({
  name,
  src,
  size = 40,
  shape = 'circle',
  variant = 'solid',
  fit = 'cover',
  className = '',
}: {
  name: string
  src?: string | null
  size?: number
  shape?: 'circle' | 'rounded'
  variant?: 'solid' | 'soft'
  /**
   * `cover` preenche e corta (foto de pessoa). `contain` mostra a imagem inteira num quadro branco
   * de cantos arredondados (logo de cliente: uma logo larga não pode ser cortada).
   */
  fit?: 'cover' | 'contain'
  className?: string
}) {
  const radius = shape === 'circle' ? '999px' : `${Math.round(size / 4)}px`
  const style = {
    width: size,
    height: size,
    borderRadius: radius,
    fontSize: Math.max(11, Math.round(size * 0.34)),
  }
  // A broken image falls back to the initials instead of the browser's broken-image icon.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (src && src !== failedSrc && fit === 'contain') {
    // Always a rounded tile, even where the initials are a circle: a circle would clip the corners
    // of a square logo.
    return (
      <img
        src={src}
        alt=""
        aria-hidden="true"
        onError={() => setFailedSrc(src)}
        className={`box-border shrink-0 border border-line-soft bg-white object-contain ${className}`}
        style={{
          ...style,
          borderRadius: Math.round(size / 4),
          padding: Math.max(2, Math.round(size * 0.06)),
        }}
      />
    )
  }
  if (src && src !== failedSrc) {
    return (
      <img
        src={src}
        alt=""
        aria-hidden="true"
        onError={() => setFailedSrc(src)}
        className={`shrink-0 object-cover ${className}`}
        style={style}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center font-bold ${variant === 'soft' ? 'bg-divider text-ink-2' : 'text-white'} ${className}`}
      style={{ ...style, background: variant === 'soft' ? undefined : colorFor(name) }}
    >
      {initials(name)}
    </span>
  )
}
