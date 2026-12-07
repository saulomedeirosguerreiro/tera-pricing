import { Icon } from '../../components/icons'
import { publicAssetUrl } from '../../lib/api/organizations'

const THUMB_COLORS = ['#22305a', '#4a5a85', '#12a57c', '#e8913a', '#6b7280', '#0a1633', '#d64545']

function thumbColor(name: string): string {
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return THUMB_COLORS[hash % THUMB_COLORS.length]
}

/** Foto do produto ou bloco colorido com ícone de caixa quando não há imagem. */
export function ProductThumb({
  name,
  imagePath,
  size,
}: {
  name: string
  imagePath: string | null
  size: number
}) {
  const style = { width: size, height: size, borderRadius: Math.round(size / 4) }
  if (imagePath) {
    return (
      <img
        src={publicAssetUrl(imagePath)}
        alt=""
        loading="lazy"
        style={style}
        className="shrink-0 border border-line-soft bg-white object-cover"
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      style={{ ...style, background: thumbColor(name) }}
      className="flex shrink-0 items-center justify-center text-white"
    >
      <Icon name="box" size={Math.round(size * 0.45)} />
    </span>
  )
}

/** Bolinhas sobrepostas das cores dos filamentos. */
export function ColorDots({ colors }: { colors: string[] }) {
  return (
    <span
      className="flex pr-1.5"
      role="img"
      aria-label={`${colors.length} ${colors.length === 1 ? 'filamento' : 'filamentos'}`}
    >
      {colors.map((color, index) => (
        <span
          key={index}
          className="-mr-1.5 h-[18px] w-[18px] rounded-full border-2 border-white shadow-[0_0_0_1px_#d5dbe6]"
          style={{ background: color }}
        />
      ))}
    </span>
  )
}
