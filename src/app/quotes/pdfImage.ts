/** Longer side of the image embedded in the PDF: sharp at the 36 pt it is drawn, small in bytes. */
const MAX_SIDE = 256

/**
 * Turns a remote image into a PNG data URI the PDF renderer can embed. react-pdf only reads PNG and
 * JPEG, while uploads may be WebP or SVG, and a remote image that fails would break the whole
 * document. Any failure (network, format, no canvas) returns null so the PDF falls back to initials.
 */
export async function pdfImageSrc(url: string): Promise<string | null> {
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
    const width = image.naturalWidth || MAX_SIDE
    const height = image.naturalHeight || MAX_SIDE
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    const dataUri = canvas.toDataURL('image/png')
    return dataUri.startsWith('data:image/png') ? dataUri : null
  } catch {
    return null
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  }
}
