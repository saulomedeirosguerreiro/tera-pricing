/** Longer side of the image embedded in the PDF: sharp at the size it is drawn, small in bytes. */
const MAX_SIDE = 256

/** An image ready for the PDF: PNG data URI plus its pixel size (to keep the proportions). */
export type PdfImage = { src: string; width: number; height: number }

/**
 * Size in points to draw the image at: as tall as `maxHeight`, as wide as its proportions ask, up
 * to `maxWidth`. A square logo stays a square; a wide wordmark gets room to stay legible.
 */
export function pdfImageBox(
  image: Pick<PdfImage, 'width' | 'height'>,
  maxHeight = 36,
  maxWidth = 96,
): { width: number; height: number } {
  const ratio = image.width > 0 && image.height > 0 ? image.width / image.height : 1
  const width = Math.min(maxWidth, maxHeight * ratio)
  return { width, height: width / ratio }
}

/**
 * Turns a remote image into a PNG data URI the PDF renderer can embed. react-pdf only reads PNG and
 * JPEG, while uploads may be WebP or SVG, and a remote image that fails would break the whole
 * document. Any failure (network, format, no canvas) returns null so the PDF falls back to initials.
 *
 * `maxSide` is the longer side in pixels: smaller for a thumbnail drawn at 28pt than for the logo.
 */
export async function pdfImageSrc(url: string, maxSide = MAX_SIDE): Promise<PdfImage | null> {
  // jsdom and very old browsers can't decode images; skip instead of waiting on a load that never comes.
  if (typeof createImageBitmap !== 'function') return null
  let objectUrl: string | null = null
  try {
    const response = await fetch(url)
    if (!response.ok) return null
    objectUrl = URL.createObjectURL(await response.blob())
    // An <img> (not createImageBitmap) so SVG logos decode too.
    const image = new Image()
    image.src = objectUrl
    await image.decode()
    // An SVG without width/height reports no natural size.
    const width = image.naturalWidth || maxSide
    const height = image.naturalHeight || maxSide
    const scale = Math.min(1, maxSide / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    const src = canvas.toDataURL('image/png')
    if (!src.startsWith('data:image/png')) return null
    return { src, width: canvas.width, height: canvas.height }
  } catch {
    return null
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  }
}
