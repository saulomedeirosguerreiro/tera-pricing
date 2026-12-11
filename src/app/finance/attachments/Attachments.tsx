import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useDropzone, type FileRejection } from 'react-dropzone'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { AnimatedItem, AnimatedList } from '../../../components/motion/AnimatedList'
import { Sheet } from '../../../components/ui/Sheet'
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_MAX_MB,
  attachmentUrl,
  deleteAttachment,
  uploadAttachments,
  type AttachmentTarget,
  type FinancialAttachment,
} from '../../../lib/api/attachments'
import { financeKeys } from '../../../lib/api/finance'
import { friendlyError } from '../../../lib/errors'
import { attachmentsOf, fileSize, useAttachments } from './attachmentHelpers'
import { ActionRow } from '../../../components/ui/ActionRow'
import { useConfirm } from '../../../components/ui/ConfirmDialog'

const FORMATS = `PDF, JPG, PNG ou WebP · até ${ATTACHMENT_MAX_MB} MB cada`

function rejection(rejections: FileRejection[]): string {
  const codes = rejections.flatMap((r) => r.errors.map((e) => e.code))
  if (codes.includes('file-invalid-type')) return 'Formato não aceito. Use PDF, JPG, PNG ou WebP.'
  if (codes.includes('file-too-large')) return `Arquivo maior que ${ATTACHMENT_MAX_MB} MB.`
  return 'Não foi possível usar este arquivo.'
}

/** Área de arrastar e soltar (ou clicar) para escolher um ou mais arquivos. */
function FileDrop({
  onFiles,
  busy,
  compact = false,
}: {
  onFiles: (files: File[]) => void
  busy?: boolean
  /** Só um botão "Anexar", para listas apertadas (cada pagamento de uma conta). */
  compact?: boolean
}) {
  const [error, setError] = useState<string | null>(null)
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    accept: ATTACHMENT_ACCEPT,
    multiple: true,
    maxSize: ATTACHMENT_MAX_MB * 1024 * 1024,
    disabled: busy,
    noClick: compact,
    noKeyboard: compact,
    onDropAccepted: (files) => {
      setError(null)
      onFiles(files)
    },
    onDropRejected: (rejections) => setError(rejection(rejections)),
  })
  if (compact) {
    return (
      <div {...getRootProps()}>
        <input {...getInputProps({ 'aria-label': 'Adicionar comprovante' })} />
        <button
          type="button"
          className={`${linkButton} gap-1 text-link`}
          disabled={busy}
          onClick={open}
        >
          <Icon name="clip" size={14} />
          {busy ? 'Enviando…' : 'Anexar comprovante'}
        </button>
        {error ? (
          <p role="alert" className="text-[13px] text-bad">
            {error}
          </p>
        ) : null}
      </div>
    )
  }
  return (
    <div>
      <div
        {...getRootProps()}
        className={`flex cursor-pointer items-center gap-3 rounded-xl border border-dashed px-3 py-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-mint-dark ${isDragActive ? 'border-mint-dark bg-mint-tint' : 'border-dash bg-white hover:border-mint-dark'} ${busy ? 'cursor-wait opacity-60' : ''}`}
      >
        <input {...getInputProps({ 'aria-label': 'Adicionar comprovante' })} />
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-ice text-muted">
          <Icon name="upload" size={18} />
        </span>
        <span className="min-w-0">
          <span className="block font-medium text-ink">
            {busy ? 'Enviando…' : 'Arraste o arquivo ou clique para escolher'}
          </span>
          <span className="block text-xs text-muted">{FORMATS}</span>
        </span>
      </div>
      {error ? (
        <p role="alert" className="mt-1.5 text-[13px] text-bad">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function FileRow({
  name,
  size,
  animated = false,
  children,
}: {
  name: string
  size: number
  /** Só para listas com id estável, dentro de um AnimatedList. */
  animated?: boolean
  children: React.ReactNode
}) {
  const Row = animated ? AnimatedItem : 'li'
  return (
    <Row>
      <div className="flex items-center gap-3 px-3 py-2">
        <Icon name="clip" size={16} className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-ink">{name}</span>
          <span className="block text-xs text-muted">{fileSize(size)}</span>
        </span>
        {children}
      </div>
    </Row>
  )
}

const linkButton =
  'inline-flex h-9 items-center rounded-lg px-2 text-[13px] font-medium hover:bg-subtle focus-visible:outline-2 focus-visible:outline-mint-dark disabled:opacity-50 max-lg:h-11'

/**
 * Comprovantes escolhidos antes de o registro existir (na baixa ou no lançamento): ficam na tela
 * e sobem logo depois de a movimentação ser criada.
 */
export function StagedAttachments({
  files,
  onChange,
}: {
  files: File[]
  onChange: (files: File[]) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] font-medium text-label">Comprovante (opcional)</span>
      <FileDrop onFiles={(added) => onChange([...files, ...added])} />
      {files.length > 0 ? (
        <ul className="divide-y divide-divider rounded-xl border border-line-soft">
          {files.map((file, index) => (
            <FileRow key={`${file.name}-${index}`} name={file.name} size={file.size}>
              <button
                type="button"
                className={`${linkButton} text-danger`}
                onClick={() => onChange(files.filter((_, i) => i !== index))}
              >
                Remover
              </button>
            </FileRow>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

/** Comprovantes de um registro que já existe: envia na hora, abre e exclui. */
export function AttachmentList({
  orgId,
  target,
  label = 'Comprovantes',
  compact = false,
}: {
  orgId: string
  target: AttachmentTarget
  label?: string
  compact?: boolean
}) {
  const queryClient = useQueryClient()
  const query = useAttachments(orgId)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const items = attachmentsOf(query.data, target)
  const refresh = () => queryClient.invalidateQueries({ queryKey: financeKeys.attachments(orgId) })

  async function add(files: File[]) {
    setBusy(true)
    setError(null)
    try {
      const failed = await uploadAttachments(orgId, target, files)
      if (failed > 0) {
        setError(
          failed === files.length
            ? 'Não foi possível enviar o arquivo.'
            : `${failed} arquivo(s) não foram enviados.`,
        )
      }
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  async function open(attachment: FinancialAttachment) {
    setError(null)
    // A aba é aberta já no clique (antes do await), senão o navegador a bloqueia como pop-up.
    const tab = window.open('', '_blank')
    try {
      const url = await attachmentUrl(attachment)
      if (tab) tab.location.href = url
      else window.location.assign(url)
    } catch (err) {
      tab?.close()
      setError(friendlyError(err, 'Não foi possível abrir o arquivo.'))
    }
  }

  const confirm = useConfirm()
  async function remove(attachment: FinancialAttachment) {
    const ok = await confirm({
      title: `Excluir o comprovante "${attachment.file_name}"?`,
      confirmLabel: 'Excluir comprovante',
      danger: true,
    })
    if (!ok) return
    setError(null)
    try {
      await deleteAttachment(attachment)
      await refresh()
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível excluir o comprovante.'))
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {compact ? null : <span className="text-[13px] font-medium text-label">{label}</span>}
      {items.length > 0 ? (
        <ul className="divide-y divide-divider rounded-xl border border-line-soft">
          <AnimatedList>
            {items.map((attachment) => (
              <FileRow
                animated
                key={attachment.id}
                name={attachment.file_name}
                size={attachment.size_bytes}
              >
                <button
                  type="button"
                  className={`${linkButton} text-link`}
                  onClick={() => void open(attachment)}
                >
                  Abrir
                </button>
                <button
                  type="button"
                  className={`${linkButton} text-danger`}
                  onClick={() => void remove(attachment)}
                >
                  Excluir
                </button>
              </FileRow>
            ))}
          </AnimatedList>
        </ul>
      ) : query.isLoading || compact ? null : (
        <p className="text-[13px] text-muted">Nenhum comprovante anexado.</p>
      )}
      <FileDrop onFiles={(files) => void add(files)} busy={busy} compact={compact} />
      {error ? (
        <p role="alert" className="text-[13px] text-bad">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Clipe com a quantidade de comprovantes; abre a lista do registro. */
export function AttachmentButton({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={
        count === 0 ? 'Anexar comprovante' : count === 1 ? '1 comprovante' : `${count} comprovantes`
      }
      title={count === 0 ? 'Anexar comprovante' : 'Ver comprovantes'}
      className={`inline-flex h-9 items-center gap-1 rounded-lg px-2 text-[13px] font-medium hover:bg-subtle focus-visible:outline-2 focus-visible:outline-mint-dark max-lg:h-11 ${count > 0 ? 'text-link' : 'text-muted'}`}
    >
      <Icon name="clip" size={16} />
      {count > 0 ? count : null}
    </button>
  )
}

export function AttachmentsSheet({
  orgId,
  target,
  title,
  onClose,
}: {
  orgId: string
  target: AttachmentTarget
  title: string
  onClose: () => void
}) {
  return (
    <Sheet
      open
      onClose={onClose}
      title="Comprovantes"
      placement="center"
      fit
      footer={
        <ActionRow>
          <Button onClick={onClose}>Concluir</Button>
        </ActionRow>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="rounded-[10px] bg-ice p-3 text-[13px] text-ink">{title}</p>
        <AttachmentList orgId={orgId} target={target} label="Arquivos" />
      </div>
    </Sheet>
  )
}
