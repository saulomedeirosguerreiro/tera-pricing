/**
 * Desenha as páginas de um PDF como imagens, com o pdf.js. Funciona igual em qualquer navegador —
 * inclusive no celular, onde PDF dentro de iframe fica em branco (Android) ou só mostra a 1ª página
 * (iOS). O pdf.js só é baixado quando a pré-visualização abre.
 */

export type PdfPageImage = { src: string; width: number; height: number }

type PdfJs = typeof import('pdfjs-dist')

let pdfjs: Promise<PdfJs> | null = null

function loadPdfJs(): Promise<PdfJs> {
  pdfjs ??= Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]).then(([lib, worker]) => {
    lib.GlobalWorkerOptions.workerSrc = worker.default
    return lib
  })
  return pdfjs
}

/** Largura (px reais) das imagens: nítida em tela retina sem pesar demais. */
export function targetPixelWidth(cssWidth: number, pixelRatio: number): number {
  return Math.round(Math.min(1800, Math.max(800, cssWidth * pixelRatio)))
}

export async function renderPdfPages(blob: Blob, pixelWidth: number): Promise<PdfPageImage[]> {
  const lib = await loadPdfJs()
  const task = lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) })
  try {
    const doc = await task.promise
    const pages: PdfPageImage[] = []
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: pixelWidth / base.width })
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(viewport.width)
      canvas.height = Math.round(viewport.height)
      await page.render({ canvas, viewport }).promise
      pages.push({ src: canvas.toDataURL('image/png'), width: base.width, height: base.height })
      page.cleanup()
    }
    return pages
  } finally {
    void task.destroy()
  }
}
