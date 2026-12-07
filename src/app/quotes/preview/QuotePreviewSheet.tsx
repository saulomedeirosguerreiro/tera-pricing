import { useEffect, useState } from 'react'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { Sheet } from '../../../components/ui/Sheet'
import type { QuoteDocumentData } from '../QuoteDocument'
import { quotePdfBlob } from '../quotePdf'
import { renderPdfPages, targetPixelWidth, type PdfPageImage } from './renderPdfPages'

type PreviewState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; blob: Blob; pages: PdfPageImage[] }

type QuotePreviewSheetProps = {
  title: string
  /** Dados do documento como estão na tela (podem ainda não estar salvos). */
  data: QuoteDocumentData
  /** Há alterações não salvas: o download salva antes, para o PDF bater com o que foi salvo. */
  unsaved: boolean
  /** Recebe o PDF já gerado; com `unsaved`, salva antes de baixar. */
  onDownload: (blob: Blob) => Promise<void>
  onClose: () => void
}

/** Largura máxima do conteúdo do modal (Sheet central "wide"). */
const MAX_CSS_WIDTH = 880

/**
 * Pré-visualização do orçamento/pedido: o mesmo PDF do "Baixar PDF", desenhado página a página
 * como imagem. Montar só quando estiver aberta (cada abertura gera o PDF de novo).
 */
export function QuotePreviewSheet({
  title,
  data,
  unsaved,
  onDownload,
  onClose,
}: QuotePreviewSheetProps) {
  const [state, setState] = useState<PreviewState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    let cancelled = false
    const cssWidth = Math.min(window.innerWidth, MAX_CSS_WIDTH)
    const pixelWidth = targetPixelWidth(cssWidth, window.devicePixelRatio || 1)
    quotePdfBlob(data)
      .then(async (blob) => {
        const pages = await renderPdfPages(blob, pixelWidth)
        if (!cancelled) setState({ status: 'ready', blob, pages })
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [data, attempt])

  async function handleDownload() {
    if (state.status !== 'ready') return
    setDownloading(true)
    try {
      await onDownload(state.blob)
    } finally {
      setDownloading(false)
    }
  }

  const footer = (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-end">
      {unsaved ? (
        <p className="flex items-center gap-1.5 text-[13px] text-muted sm:mr-auto">
          <Icon name="alert" size={15} className="shrink-0" />
          Inclui alterações ainda não salvas.
        </p>
      ) : null}
      <div className="flex gap-2.5">
        <Button variant="secondary" size="lg" className="flex-1 sm:flex-none" onClick={onClose}>
          Fechar
        </Button>
        <Button
          size="lg"
          className="flex-[2] sm:flex-none"
          disabled={state.status !== 'ready' || downloading}
          onClick={() => void handleDownload()}
        >
          <Icon name="download" size={16} />
          {downloading ? 'Gerando…' : unsaved ? 'Salvar e baixar PDF' : 'Baixar PDF'}
        </Button>
      </div>
    </div>
  )

  return (
    <Sheet open onClose={onClose} title={title} placement="center" wide footer={footer}>
      <div className="flex flex-col gap-3 rounded-xl bg-ice p-2 sm:gap-4 sm:p-4">
        {state.status === 'ready' ? (
          state.pages.map((page, i) => (
            <img
              key={i}
              src={page.src}
              width={page.width}
              height={page.height}
              alt={`Página ${i + 1} de ${state.pages.length}`}
              className="h-auto w-full rounded-[4px] bg-white shadow-[0_1px_3px_rgba(10,22,51,.12),0_4px_16px_rgba(10,22,51,.06)]"
            />
          ))
        ) : state.status === 'error' ? (
          <div
            role="alert"
            className="flex aspect-[210/297] w-full flex-col items-center justify-center gap-3 rounded-[4px] bg-white p-6 text-center text-sm text-muted"
          >
            Não foi possível gerar a pré-visualização.
            <Button
              variant="secondary"
              onClick={() => {
                setState({ status: 'loading' })
                setAttempt((n) => n + 1)
              }}
            >
              Tentar de novo
            </Button>
          </div>
        ) : (
          <div
            role="status"
            className="flex aspect-[210/297] w-full items-center justify-center gap-2 rounded-[4px] bg-white text-sm text-muted"
          >
            <span
              className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-mint-dark"
              aria-hidden="true"
            />
            Gerando pré-visualização…
          </div>
        )}
      </div>
    </Sheet>
  )
}
