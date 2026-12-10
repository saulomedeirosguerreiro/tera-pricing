import { pdf } from '@react-pdf/renderer'
import { quoteNumber, type Quote } from '../../lib/api/quotes'
import { pdfImageSrc } from './pdfImage'
import { QuoteDocument, type QuoteDocumentData } from './QuoteDocument'

function filenameSlug(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\w]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'cliente'
  )
}

/** Gera o PDF no navegador. A pré-visualização mostra exatamente este arquivo. */
export async function quotePdfBlob({ clientImageUrl, ...data }: QuoteDocumentData): Promise<Blob> {
  const clientImage = clientImageUrl ? await pdfImageSrc(clientImageUrl) : null
  return pdf(<QuoteDocument {...data} clientImage={clientImage} />).toBlob()
}

export function quotePdfFilename(quote: Quote): string {
  const docLabel = quote.doc_type === 'order' ? 'Pedido' : 'Orcamento'
  return `${docLabel}-${quoteNumber(quote)}-${filenameSlug(quote.client_name_snapshot)}.pdf`
}

/** Dispara o download de um PDF já gerado — sem diálogo de impressão, sem servidor. */
export function savePdf(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Generates the PDF client-side and triggers a browser download — no print dialog, no server. */
export async function downloadQuotePdf(data: QuoteDocumentData): Promise<void> {
  savePdf(await quotePdfBlob(data), quotePdfFilename(data.quote))
}
