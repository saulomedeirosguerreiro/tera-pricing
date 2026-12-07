import type { FileRejection } from 'react-dropzone'

/** Motivo da recusa de um arquivo, em pt-BR. */
export function rejectionMessage(rejections: FileRejection[], maxSizeMb: number): string {
  const codes = rejections.flatMap((r) => r.errors.map((e) => e.code))
  if (codes.includes('too-many-files')) return 'Envie uma imagem por vez.'
  if (codes.includes('file-invalid-type'))
    return 'Formato não suportado. Use PNG, JPG, WebP ou SVG.'
  if (codes.includes('file-too-large')) return `Arquivo maior que ${maxSizeMb} MB.`
  return 'Não foi possível usar este arquivo.'
}
