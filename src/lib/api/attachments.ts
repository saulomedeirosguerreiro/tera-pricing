import { supabase } from '../supabase/client'
import type { Tables } from '../../types/database'

/**
 * Comprovantes de títulos e movimentações. Os arquivos ficam no bucket privado `finance-docs`
 * (só proprietário e admin leem); a tela abre cada um por um link assinado de curta duração.
 */
export type FinancialAttachment = Tables<'financial_attachments'>

/** A quem o comprovante pertence: um título ou uma movimentação. */
export type AttachmentTarget = { entry_id: string } | { transaction_id: string }

export const ATTACHMENT_MAX_MB = 10
export const ATTACHMENT_ACCEPT = {
  'application/pdf': ['.pdf'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
}

const BUCKET = 'finance-docs'

export async function listAttachments(organizationId: string): Promise<FinancialAttachment[]> {
  const { data, error } = await supabase
    .from('financial_attachments')
    .select('*')
    .eq('organization_id', organizationId)
    .order('created_at')
  if (error) throw error
  return data
}

/** Nome seguro para o caminho no Storage; o nome original fica guardado na tabela. */
function safeName(name: string): string {
  const cleaned = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return cleaned.slice(-80) || 'arquivo'
}

export async function uploadAttachment(
  organizationId: string,
  target: AttachmentTarget,
  file: File,
): Promise<void> {
  const [kind, id] =
    'entry_id' in target ? ['entry', target.entry_id] : ['transaction', target.transaction_id]
  const path = `${organizationId}/${kind}/${id}/${crypto.randomUUID()}-${safeName(file.name)}`
  const uploaded = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type })
  if (uploaded.error) throw uploaded.error
  const { error } = await supabase.from('financial_attachments').insert({
    organization_id: organizationId,
    ...target,
    storage_path: path,
    file_name: file.name,
    mime_type: file.type,
    size_bytes: file.size,
  })
  if (error) {
    await removeAttachmentFiles([path])
    throw error
  }
}

/** Envia vários de uma vez; devolve quantos falharam (a baixa em si já foi gravada). */
export async function uploadAttachments(
  organizationId: string,
  target: AttachmentTarget,
  files: File[],
): Promise<number> {
  const results = await Promise.allSettled(
    files.map((file) => uploadAttachment(organizationId, target, file)),
  )
  return results.filter((r) => r.status === 'rejected').length
}

/** Link assinado, válido por um minuto, para abrir ou baixar o arquivo. */
export async function attachmentUrl(attachment: FinancialAttachment): Promise<string> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(attachment.storage_path, 60)
  if (error) throw error
  return data.signedUrl
}

export async function deleteAttachment(attachment: FinancialAttachment): Promise<void> {
  const { error } = await supabase.from('financial_attachments').delete().eq('id', attachment.id)
  if (error) throw error
  await removeAttachmentFiles([attachment.storage_path])
}

/** Caminhos dos arquivos de um registro, lidos antes de excluí-lo (as linhas caem em cascata). */
export async function attachmentPaths(target: AttachmentTarget): Promise<string[]> {
  const [column, id] =
    'entry_id' in target
      ? (['entry_id', target.entry_id] as const)
      : (['transaction_id', target.transaction_id] as const)
  const { data } = await supabase
    .from('financial_attachments')
    .select('storage_path')
    .eq(column, id)
  return (data ?? []).map((row) => row.storage_path)
}

/** Melhor esforço: um arquivo órfão no Storage não deve impedir a operação que o deixou. */
export async function removeAttachmentFiles(paths: string[]): Promise<void> {
  if (paths.length === 0) return
  try {
    await supabase.storage.from(BUCKET).remove(paths)
  } catch {
    // ignore
  }
}
