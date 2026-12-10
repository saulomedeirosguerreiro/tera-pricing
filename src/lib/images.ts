/**
 * Scales an image down so its longer side is at most `max` px, keeping the proportions (no crop: a
 * wide logo must stay whole) and re-encoding as WebP. SVGs and anything the browser can't
 * decode/encode are returned untouched.
 */
export async function fitImage(file: File, max = 512): Promise<File> {
  try {
    if (file.type === 'image/svg+xml' || typeof createImageBitmap !== 'function') return file
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.9),
    )
    if (!blob || blob.type !== 'image/webp') return file
    return new File([blob], 'image.webp', { type: 'image/webp' })
  } catch {
    return file
  }
}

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
