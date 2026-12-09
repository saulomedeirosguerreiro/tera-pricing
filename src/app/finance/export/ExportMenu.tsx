import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../../components/icons'
import type { ExportDoc } from '../../../lib/finance/export'
import { exportDoc, type ExportFormat } from './exportFiles'

const FORMATS: { value: ExportFormat; label: string; hint: string }[] = [
  { value: 'pdf', label: 'PDF', hint: 'Para imprimir ou enviar' },
  { value: 'xlsx', label: 'Excel', hint: 'Planilha com totais' },
  { value: 'csv', label: 'CSV', hint: 'Para importar em outro sistema' },
]

type Props = {
  /** Montado só na hora de exportar, com o que a tela está mostrando naquele momento. */
  build: () => ExportDoc
  formats?: ExportFormat[]
  disabled?: boolean
  label?: string
}

/** Botão "Exportar" com os formatos. O arquivo é gerado no navegador: nada sai para um servidor. */
export function ExportMenu({
  build,
  formats = ['pdf', 'xlsx', 'csv'],
  disabled = false,
  label = 'Exportar',
}: Props) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<ExportFormat | null>(null)
  const [error, setError] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === 'Escape'
          : !ref.current?.contains(event.target as Node)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  async function run(format: ExportFormat) {
    setBusy(format)
    setError(false)
    try {
      await exportDoc(build(), format)
      setOpen(false)
    } catch {
      setError(true)
    } finally {
      setBusy(null)
    }
  }

  const options = FORMATS.filter((format) => formats.includes(format.value))
  const single = options.length === 1 ? options[0] : null

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={disabled || busy != null}
        aria-haspopup={single ? undefined : 'menu'}
        aria-expanded={single ? undefined : open}
        onClick={() => (single ? void run(single.value) : setOpen((value) => !value))}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-line-soft bg-white px-4 text-sm font-medium whitespace-nowrap text-ink transition-colors hover:border-dash hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Icon name="download" size={16} />
        {busy ? 'Gerando…' : single ? `${label} ${single.label}` : label}
      </button>
      {open && !single ? (
        <div
          role="menu"
          aria-label="Formato do arquivo"
          className="absolute right-0 z-20 mt-1 w-60 overflow-hidden rounded-xl border border-line-soft bg-white py-1 shadow-lg"
        >
          {options.map((format) => (
            <button
              key={format.value}
              type="button"
              role="menuitem"
              disabled={busy != null}
              onClick={() => void run(format.value)}
              className="flex w-full flex-col px-4 py-2 text-left hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none disabled:opacity-50"
            >
              <span className="text-sm font-semibold text-ink">{format.label}</span>
              <span className="text-xs text-muted">{format.hint}</span>
            </button>
          ))}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="absolute right-0 mt-1 text-[13px] whitespace-nowrap text-bad">
          Não foi possível gerar o arquivo.
        </p>
      ) : null}
    </div>
  )
}
