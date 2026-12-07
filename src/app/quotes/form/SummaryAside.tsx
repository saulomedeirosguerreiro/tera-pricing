import type { ComponentProps, ReactNode } from 'react'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { Card, CardHeader } from '../../../components/ui/Card'
import { money, percent } from '../../../lib/format'
import { commissionRateLabel } from '../../../lib/quotes/commission'
import { DocumentDiscountRow } from './DocumentDiscountRow'

export type CostSummary = { cost: number; profit: number; margin: number | null }

type SummaryAsideProps = {
  itemCount: number
  itemsSubtotal: number
  modelingTotal: number | null
  /** Desconto do documento (itens + modelagem), editado aqui e salvo com o formulário. */
  discount: ComponentProps<typeof DocumentDiscountRow>
  total: number
  /** Vendedor e comissão desta venda — só no sistema, nunca no PDF/WhatsApp. */
  seller: { name: string; rate: number | null; amount: number } | null
  productionTime: string
  plates: number
  costs: CostSummary | null
  notice: string | null
  sending: boolean
  converting: boolean
  canConvert: boolean
  onWhatsapp: () => void
  onConvert: () => void
  /** Orçamento rápido: valores digitados, sem prazo/mesas calculados. */
  quick?: boolean
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className="font-medium text-ink">{children}</span>
    </div>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[10px] bg-ice p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-[15px] font-semibold text-ink">{value}</p>
    </div>
  )
}

/** Coluna lateral: resumo de valores, custos (owner/admin) e ações de envio. */
export function SummaryAside({
  itemCount,
  itemsSubtotal,
  modelingTotal,
  discount,
  total,
  seller,
  productionTime,
  plates,
  costs,
  notice,
  sending,
  converting,
  canConvert,
  onWhatsapp,
  onConvert,
  quick = false,
}: SummaryAsideProps) {
  return (
    <aside aria-label="Resumo" className="flex flex-col gap-4">
      <Card className="p-4 sm:p-[22px]">
        <CardHeader title="Resumo" />
        <div className="flex flex-col gap-2.5 text-sm">
          <Row label={`Subtotal (${itemCount} ${itemCount === 1 ? 'item' : 'itens'})`}>
            {money(itemsSubtotal)}
          </Row>
          {modelingTotal != null ? <Row label="Modelagem 3D">{money(modelingTotal)}</Row> : null}
          <DocumentDiscountRow {...discount} />
        </div>
        <div className="mt-4 flex items-baseline justify-between border-t border-line-soft pt-4">
          <span className="text-sm font-semibold text-ink">Total</span>
          <span className="font-display text-[32px] leading-none font-bold tracking-tight text-ink">
            {money(total)}
          </span>
        </div>
        {seller ? (
          <div
            aria-label="Vendedor e comissão"
            className="mt-4 flex flex-col gap-1.5 rounded-[10px] border border-line-soft p-3 text-[13px]"
          >
            <div className="flex justify-between gap-3">
              <span className="text-muted">Vendedor responsável</span>
              <span className="truncate font-medium text-ink">{seller.name}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">
                Comissão{seller.rate != null ? ` (${commissionRateLabel(seller.rate)})` : ''}
              </span>
              <span className="font-semibold text-ink">{money(seller.amount)}</span>
            </div>
          </div>
        ) : null}
        {quick ? (
          <p className="mt-4 flex items-start gap-2 rounded-[10px] bg-[#fff6ec] p-3 text-[13px] text-[#8a3d0c]">
            <Icon name="zap" size={15} strokeWidth={2.2} className="mt-0.5 shrink-0" />
            Orçamento rápido: valores digitados, sem cálculo de custo e prazo.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <Tile label="Prazo de produção" value={productionTime} />
            <Tile label="Mesas" value={String(plates)} />
          </div>
        )}
      </Card>

      {costs ? (
        <section
          aria-label="Custo, lucro e margem"
          className="rounded-[14px] bg-ink p-5 text-white"
        >
          <p className="text-xs font-semibold tracking-[0.08em] text-on-dark-2 uppercase">
            Visível só para proprietário e admin
          </p>
          <div className="mt-3 grid grid-cols-3 gap-3">
            <div>
              <p className="text-xs text-on-dark-2">Custo</p>
              <p className="mt-1 text-base font-semibold">{money(costs.cost)}</p>
            </div>
            <div>
              <p className="text-xs text-on-dark-2">Lucro</p>
              <p className="mt-1 text-base font-semibold text-mint">{money(costs.profit)}</p>
            </div>
            <div>
              <p className="text-xs text-on-dark-2">Margem</p>
              <p className="mt-1 text-base font-semibold">{percent(costs.margin)}</p>
            </div>
          </div>
          {modelingTotal != null ? (
            <p className="mt-3 text-xs text-on-dark-2">
              A modelagem 3D entra com custo zero neste cálculo.
            </p>
          ) : null}
        </section>
      ) : null}

      <div className="flex flex-col gap-2.5">
        <Button
          variant="accent"
          className="hidden !h-11 lg:inline-flex"
          disabled={sending}
          onClick={onWhatsapp}
        >
          <Icon name="message" size={17} />
          {sending ? 'Preparando…' : 'Enviar pelo WhatsApp'}
        </Button>
        {canConvert ? (
          <Button variant="secondary" className="!h-11" disabled={converting} onClick={onConvert}>
            {converting ? 'Convertendo…' : 'Converter em pedido'}
          </Button>
        ) : null}
        {notice ? (
          <p role="status" className="text-[13px] text-link-hover">
            {notice}
          </p>
        ) : null}
      </div>
    </aside>
  )
}
