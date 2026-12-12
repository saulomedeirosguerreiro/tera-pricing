import { useState, type ReactNode } from 'react'
import { useDropzone } from 'react-dropzone'
import { Icon } from '../icons'
import { rejectionMessage } from './dropzoneMessages'

const ACCEPT = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
  'image/svg+xml': ['.svg'],
}

type ImageDropzoneProps = {
  label: string
  /** Texto de apoio abaixo do rótulo (ex.: "Opcional · aparece nos orçamentos em PDF"). */
  hint?: ReactNode
  previewUrl?: string | null
  /** Prévia alternativa quando não há imagem (ex.: avatar com iniciais). */
  placeholder?: ReactNode
  fileName?: string | null
  onFile: (file: File) => void
  uploading?: boolean
  disabled?: boolean
  disabledHint?: string
  maxSizeMb?: number
  /** row: faixa com botão; tile: quadrado 136 px; thumb: miniatura 44–56 px para linhas de tabela. */
  variant?: 'row' | 'tile' | 'thumb'
  className?: string
}

/** Área de imagem com arrastar e soltar ou clique para selecionar (react-dropzone). */
export function ImageDropzone({
  label,
  hint,
  previewUrl,
  placeholder,
  fileName,
  onFile,
  uploading = false,
  disabled = false,
  disabledHint,
  maxSizeMb = 5,
  variant = 'row',
  className = '',
}: ImageDropzoneProps) {
  const [error, setError] = useState<string | null>(null)
  const blocked = disabled || uploading
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    accept: ACCEPT,
    multiple: false,
    maxFiles: 1,
    maxSize: maxSizeMb * 1024 * 1024,
    disabled: blocked,
    noClick: variant === 'row',
    onDropAccepted: (files) => {
      setError(null)
      if (files[0]) onFile(files[0])
    },
    onDropRejected: (rejections) => setError(rejectionMessage(rejections, maxSizeMb)),
  })

  const hasImage = !!previewUrl || !!fileName
  const actionLabel = uploading ? 'Enviando…' : hasImage ? 'Trocar imagem' : 'Selecionar imagem'
  const formats = `PNG, JPG, WebP ou SVG · até ${maxSizeMb} MB`
  const stateClass = isDragActive
    ? 'border-mint-dark bg-mint-tint'
    : blocked
      ? 'border-line-soft bg-subtle'
      : 'border-dash bg-white hover:border-mint-dark'

  const errorNode = error ? (
    <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-danger">
      <Icon name="alert" size={14} strokeWidth={2} />
      {error}
    </p>
  ) : null

  if (variant === 'thumb') {
    return (
      <div className={className}>
        <div
          {...getRootProps({
            'aria-label': `${label}: ${hasImage ? 'trocar a imagem' : 'arraste uma imagem ou selecione um arquivo'}`,
            title: hasImage ? 'Trocar imagem' : 'Adicionar imagem (opcional)',
          })}
          className={`relative flex size-14 cursor-pointer items-center justify-center overflow-hidden rounded-xl border-[1.5px] border-dashed text-muted transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark aria-disabled:cursor-not-allowed lg:size-11 ${stateClass}`}
        >
          <input {...getInputProps()} />
          {previewUrl ? (
            <img src={previewUrl} alt="" className="absolute inset-0 size-full object-cover" />
          ) : (
            <Icon name={isDragActive ? 'download' : uploading ? 'upload' : 'image'} size={20} />
          )}
        </div>
        {error ? (
          <p role="alert" className="mt-1 max-w-40 text-[11px] font-medium text-danger">
            {error}
          </p>
        ) : null}
      </div>
    )
  }

  if (variant === 'tile') {
    return (
      <div className={className}>
        <div
          {...getRootProps({
            'aria-label': `${label}: arraste uma imagem ou selecione um arquivo`,
          })}
          className={`relative flex size-[136px] cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-[14px] border-[1.5px] border-dashed p-3 text-center text-xs text-muted transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark aria-disabled:cursor-not-allowed ${stateClass}`}
        >
          <input {...getInputProps()} />
          {previewUrl ? (
            <img src={previewUrl} alt="" className="absolute inset-0 size-full object-cover" />
          ) : null}
          <span
            className={`relative z-10 flex flex-col items-center gap-1 ${previewUrl ? 'rounded-lg bg-white/90 px-2 py-1 font-semibold text-ink' : ''}`}
          >
            <Icon name={isDragActive ? 'download' : 'image'} size={22} />
            {isDragActive ? 'Solte aqui' : blocked && disabledHint ? disabledHint : actionLabel}
            {!previewUrl && !blocked && !isDragActive ? (
              <span className="text-[11px] text-[#7b869b]">ou arraste aqui</span>
            ) : null}
          </span>
        </div>
        {errorNode}
      </div>
    )
  }

  return (
    <div className={className}>
      {/* Em caixas estreitas (o card do onboarding tem 440 px) o botão desce para a linha de
          baixo, em vez de espremer o texto até sobrar uma palavra por linha. */}
      <div
        {...getRootProps({ 'aria-label': `${label}: arraste uma imagem aqui` })}
        className={`flex min-h-[72px] flex-wrap items-center gap-x-3.5 gap-y-3 rounded-xl border-[1.5px] border-dashed p-3.5 transition-colors ${stateClass}`}
      >
        <input {...getInputProps()} />
        <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-ice text-muted">
          {previewUrl ? (
            <img src={previewUrl} alt="" className="size-full object-contain" />
          ) : placeholder ? (
            placeholder
          ) : (
            <Icon name={isDragActive ? 'download' : 'image'} size={22} />
          )}
        </span>
        <span className="min-w-[10rem] flex-1 text-[13px] text-muted">
          <strong className={`block text-[15px] text-ink lg:text-sm ${fileName ? 'truncate' : ''}`}>
            {isDragActive ? 'Solte para usar esta imagem' : (fileName ?? label)}
          </strong>
          {blocked && !uploading && disabledHint ? (
            disabledHint
          ) : (
            <>
              {hint ? <span className="block">{hint}</span> : null}
              {fileName ? null : (
                <>
                  <span className="hidden text-xs text-[#7b869b] sm:block">
                    Arraste a imagem aqui · {formats}
                  </span>
                  <span className="block text-xs text-[#7b869b] sm:hidden">{formats}</span>
                </>
              )}
            </>
          )}
        </span>
        <button
          type="button"
          onClick={open}
          disabled={blocked}
          className="inline-flex min-h-11 shrink-0 grow items-center justify-center gap-1.5 rounded-lg border border-line-soft bg-white px-3 text-[13px] font-semibold text-ink transition-colors hover:border-dash hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark disabled:cursor-not-allowed disabled:opacity-50 sm:grow-0 lg:min-h-9"
        >
          <Icon name="upload" size={15} />
          {actionLabel}
        </button>
      </div>
      {errorNode}
    </div>
  )
}
