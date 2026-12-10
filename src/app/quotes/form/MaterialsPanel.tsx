import type { ReactNode } from 'react'
import { Card, CardHeader } from '../../../components/ui/Card'
import { type MaterialSummary } from '../../../lib/quotes/materials'

const GRAMS = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })

const gramsLabel = (grams: number) => `${GRAMS.format(grams)} g`
const rollsLabel = (rolls: number) => (rolls === 1 ? '1 rolo' : `${rolls} rolos`)

/**
 * Materiais para produção (orçamento, pedido e simulação no produto): filamento por cor e rolos de
 * 1 kg a comprar. Só no sistema — não entra no PDF nem no WhatsApp.
 */
export function MaterialsPanel({
  summary,
  loading = false,
  emptyText = 'Nenhum item tem filamento cadastrado no produto.',
  showMissing = true,
  children,
}: {
  summary: MaterialSummary | null
  loading?: boolean
  emptyText?: string
  /** Aviso de itens que ficaram de fora (avulsos/sem filamento) — não faz sentido no produto. */
  showMissing?: boolean
  /** Controles logo abaixo do cabeçalho (ex.: quantidade da simulação no produto). */
  children?: ReactNode
}) {
  return (
    <Card className="p-4 sm:p-[22px]" aria-label="Materiais para produção">
      <CardHeader
        title="Materiais para produção"
        subtitle="Uso interno · não aparece para o cliente"
      />
      {children}
      {loading || !summary ? (
        <p className="text-sm text-muted">Calculando…</p>
      ) : summary.colors.length === 0 ? (
        <p className="text-sm text-muted">{emptyText}</p>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-divider text-sm">
            {summary.colors.map((c) => (
              <li key={c.color} className="flex items-center gap-3 py-2.5 first:pt-0">
                <span
                  aria-hidden="true"
                  className="size-5 shrink-0 rounded-full border border-line"
                  style={{ backgroundColor: c.color }}
                />
                <span className="min-w-0 flex-1 font-mono text-[13px] text-muted">{c.color}</span>
                <span className="font-medium text-ink">{gramsLabel(c.grams)}</span>
                <span className="w-[72px] text-right font-semibold text-ink">
                  {rollsLabel(c.rolls)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-baseline justify-between border-t border-line-soft pt-3 text-sm">
            <span className="text-muted">Total · rolos de 1 kg</span>
            <span className="font-semibold text-ink">
              {gramsLabel(summary.totalGrams)} · {rollsLabel(summary.totalRolls)}
            </span>
          </div>
        </>
      )}
      {showMissing && summary && summary.missingItems > 0 ? (
        <p className="mt-3 text-[13px] text-muted">
          {summary.missingItems === 1
            ? '1 item sem dados de filamento (item avulso ou produto sem cores) ficou de fora.'
            : `${summary.missingItems} itens sem dados de filamento (avulsos ou produtos sem cores) ficaram de fora.`}
        </p>
      ) : null}
    </Card>
  )
}
