import { pdf } from '@react-pdf/renderer'
import { publicAssetUrl } from '../../lib/api/organizations'
import { quoteNumber, type Quote } from '../../lib/api/quotes'
import { pdfImageSrc, type PdfImage } from './pdfImage'
import { itemImagePath, QuoteDocument, type QuoteDocumentData } from './QuoteDocument'

function filenameSlug(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\w]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'cliente'
  )
}

/** Miniatura do item no PDF: 28pt na página, então 128px já é mais do que o suficiente. */
const THUMB_SIDE = 128

type QuoteImageSource = Pick<QuoteDocumentData, 'quote' | 'items' | 'products'>

/** Caminhos das fotos que o documento vai desenhar, sem repetição (dois itens do mesmo produto
 *  usam o mesmo arquivo) e vazio quando o orçamento está sem imagens. */
export function quoteItemImagePaths({ quote, items, products }: QuoteImageSource): string[] {
  if (!quote.show_images) return []
  const paths = items
    .map((item) => itemImagePath(item, products))
    .filter((path): path is string => !!path)
  return [...new Set(paths)]
}

/** Baixa e converte as fotos dos itens para PNG: o react-pdf só lê PNG/JPEG/SVG, e os uploads são
 *  WebP. A que não carregar fica de fora do mapa e o item sai sem miniatura. */
async function quoteItemImages(data: QuoteImageSource): Promise<Map<string, PdfImage>> {
  const entries = await Promise.all(
    quoteItemImagePaths(data).map(
      async (path) => [path, await pdfImageSrc(publicAssetUrl(path), THUMB_SIDE)] as const,
    ),
  )
  return new Map(entries.filter((entry): entry is [string, PdfImage] => !!entry[1]))
}

/** Gera o PDF no navegador. A pré-visualização mostra exatamente este arquivo. */
export async function quotePdfBlob({ clientImageUrl, ...data }: QuoteDocumentData): Promise<Blob> {
  const [clientImage, itemImages] = await Promise.all([
    clientImageUrl ? pdfImageSrc(clientImageUrl) : null,
    quoteItemImages(data),
  ])
  return pdf(<QuoteDocument {...data} clientImage={clientImage} itemImages={itemImages} />).toBlob()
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
