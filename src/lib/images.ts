/**
 * Center-crops a photo to a square and scales it down to `size` px as WebP, so a 5 MB phone photo
 * becomes a few dozen KB before it is uploaded. Falls back to the original file when the browser
 * (or the test environment) can't decode/encode it.
 */
export async function squarePhoto(file: File, size = 512): Promise<File> {
  try {
    if (typeof createImageBitmap !== 'function') return file
    const bitmap = await createImageBitmap(file)
    const side = Math.min(bitmap.width, bitmap.height)
    const target = Math.min(size, side)
    const canvas = document.createElement('canvas')
    canvas.width = target
    canvas.height = target
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      target,
      target,
    )
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.85),
    )
    if (!blob || blob.type !== 'image/webp') return file
    return new File([blob], 'photo.webp', { type: 'image/webp' })
  } catch {
    return file
  }
}
