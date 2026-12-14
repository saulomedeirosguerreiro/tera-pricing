import { useState } from 'react'
import { Icon } from '../../components/icons'
import { friendlyError } from '../../lib/errors'
import { DATASETS, type DatasetKey, exportDataset } from '../../lib/export/dataExport'
import { track } from '../../lib/analytics/ga'

/** Lista de downloads CSV ("Exportar meus dados"): funciona mesmo com a assinatura bloqueada. */
export function DataExportList({
  organizationId,
  canManage,
}: {
  organizationId: string
  canManage: boolean
}) {
  const [busy, setBusy] = useState<DatasetKey | null>(null)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)

  async function download(key: DatasetKey, label: string) {
    setBusy(key)
    setMessage(null)
    try {
      const count = await exportDataset(key, organizationId)
      track('data_exported', { dataset: key })
      setMessage({
        tone: 'ok',
        text: `${label}: ${count} ${count === 1 ? 'registro exportado' : 'registros exportados'}.`,
      })
    } catch (err) {
      setMessage({ tone: 'error', text: friendlyError(err, `Não foi possível exportar ${label}.`) })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="divide-y divide-divider overflow-hidden rounded-[14px] border border-line-soft bg-white">
        {DATASETS.filter((d) => canManage || !d.managersOnly).map((dataset) => (
          <li key={dataset.key}>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void download(dataset.key, dataset.label)}
              className="flex min-h-12 w-full items-center gap-3 bg-white px-4 py-2 text-left text-sm text-ink transition hover:bg-subtle disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-mint-dark"
            >
              <Icon name="download" size={18} className="shrink-0 text-link" />
              <span className="flex-1 font-medium break-words">{dataset.label}</span>
              <span className="shrink-0 text-xs text-muted">
                {busy === dataset.key ? 'Gerando…' : 'CSV'}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {message ? (
        <p
          role="status"
          className={`text-[13px] ${message.tone === 'ok' ? 'text-muted' : 'text-danger'}`}
        >
          {message.text}
        </p>
      ) : null}
    </div>
  )
}
