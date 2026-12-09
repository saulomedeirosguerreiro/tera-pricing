import { useQuery } from '@tanstack/react-query'
import {
  listAttachments,
  type AttachmentTarget,
  type FinancialAttachment,
} from '../../../lib/api/attachments'
import { financeKeys } from '../../../lib/api/finance'

export function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

/** Comprovantes de toda a empresa, numa consulta só; cada tela filtra os do seu registro. */
export function useAttachments(orgId: string) {
  return useQuery({
    queryKey: financeKeys.attachments(orgId),
    queryFn: () => listAttachments(orgId),
  })
}

export function attachmentsOf(
  all: FinancialAttachment[] | undefined,
  target: AttachmentTarget,
): FinancialAttachment[] {
  return (all ?? []).filter((a) =>
    'entry_id' in target
      ? a.entry_id === target.entry_id
      : a.transaction_id === target.transaction_id,
  )
}
