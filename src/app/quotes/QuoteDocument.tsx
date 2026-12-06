import { publicAssetUrl, type Organization } from '../../lib/api/organizations'
import type { Product } from '../../lib/api/products'
import { quoteNumber, type Quote, type QuoteItemLine } from '../../lib/api/quotes'
import { money } from '../../lib/format'
import { modelingTotal, quoteTotal, type ModelingInput } from '../../lib/quotes/totals'

function dateBR(date: Date): string {
  return date.toLocaleDateString('pt-BR')
}

/**
 * Printable A4 document, ported from the original sketch's docHTML() (docs/esboco-original.html:766).
 * Renders with live org branding (logo/name/contact) instead of a hardcoded "Tera" — the whole
 * point of the multi-tenant rewrite. SHOW_LEAD_TIME stays off, same decision confirmed in Fase 2b:
 * no delivery-time field or line here.
 */
export function QuoteDocument({
  org,
  quote,
  items,
  products,
}: {
  org: Organization
  quote: Quote
  items: QuoteItemLine[]
  products: Product[]
}) {
  const isOrder = quote.doc_type === 'order'
  const today = new Date()
  const validUntil = new Date(today)
  validUntil.setDate(validUntil.getDate() + (quote.validity_days || 0))

  const modeling: ModelingInput = {
    on: quote.modeling_on,
    mode: quote.modeling_mode === 'fixed' ? 'fixed' : 'hours',
    hours: quote.modeling_hours,
    rate: quote.modeling_rate,
    fixed: quote.modeling_fixed,
  }
  const modelTotal = modelingTotal(modeling, org.default_model_rate)
  const grandTotal = quoteTotal(
    items.map((item) => item.total_snapshot),
    modeling,
    org.default_model_rate,
  )
  const effectiveRate = modeling.rate ?? org.default_model_rate

  const companyLines = [
    org.doc_cnpj ? `CNPJ ${org.doc_cnpj}` : null,
    org.doc_city || null,
    org.doc_phone || null,
    org.doc_email || null,
  ].filter((line): line is string => !!line)

  const showImages = quote.show_images

  return (
    <div className="mx-auto w-full max-w-[794px] bg-white p-10 text-[13px] leading-relaxed text-ink print:max-w-none print:p-0">
      <div className="flex items-start justify-between gap-5 border-b-[3px] border-ink pb-5">
        <div className="flex items-center gap-3">
          {org.logo_path ? (
            <img src={publicAssetUrl(org.logo_path)} alt="" className="h-11 w-11 object-contain" />
          ) : null}
          <span className="font-display text-3xl font-bold tracking-tight">{org.name}</span>
        </div>
        <div className="text-right text-xs text-muted">
          {companyLines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </div>

      <div className="mt-6 mb-4 flex items-end justify-between">
        <h1 className="font-display text-2xl font-bold">{isOrder ? 'Pedido' : 'Orçamento'}</h1>
        <div className="text-right text-xs text-muted">
          <p>
            Nº <b className="text-ink">{quoteNumber(quote)}</b>
          </p>
          {isOrder ? (
            <p>
              Data do pedido <b className="text-ink">{dateBR(today)}</b>
            </p>
          ) : (
            <>
              <p>Emitido em {dateBR(today)}</p>
              <p>
                Válido até <b className="text-ink">{dateBR(validUntil)}</b>
              </p>
            </>
          )}
        </div>
      </div>

      <div className="mb-5 rounded-lg bg-ice px-4 py-3">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Cliente</p>
        <p className="font-bold">{quote.client_name_snapshot || '—'}</p>
        {quote.client_contact ? <p>{quote.client_contact}</p> : null}
      </div>

      <table className="mb-2 w-full border-collapse">
        <thead>
          <tr className="border-b border-ink text-right text-[10px] uppercase tracking-wide text-muted">
            <th className="pb-2 text-left">Item</th>
            <th className="pb-2">Quantidade</th>
            <th className="pb-2">Preço unitário</th>
            <th className="pb-2">Total</th>
          </tr>
        </thead>
        <tbody>
          {quote.modeling_on ? (
            <tr className="border-b border-line">
              <td className="py-2.5">
                <b>Modelagem 3D</b>
                {quote.modeling_desc ? (
                  <>
                    <br />
                    <span className="text-muted">{quote.modeling_desc}</span>
                  </>
                ) : null}
              </td>
              <td className="py-2.5 text-right">
                {modeling.mode === 'fixed' ? '1 serviço' : `${modeling.hours} h`}
              </td>
              <td className="py-2.5 text-right">
                {modeling.mode === 'fixed' ? money(modeling.fixed) : `${money(effectiveRate)}/h`}
              </td>
              <td className="py-2.5 text-right font-bold">{money(modelTotal)}</td>
            </tr>
          ) : null}
          {items.length === 0 && !quote.modeling_on ? (
            <tr>
              <td colSpan={4} className="py-6 text-center text-muted">
                Adicione itens ao orçamento
              </td>
            </tr>
          ) : (
            items.map((item) => {
              const product = products.find((p) => p.id === item.product_id)
              return (
                <tr key={item.id} className="border-b border-line">
                  <td className="py-2.5">
                    <div className="flex items-center gap-3">
                      {showImages ? (
                        product?.image_path ? (
                          <img
                            src={publicAssetUrl(product.image_path)}
                            alt=""
                            className="h-12 w-12 flex-none rounded-lg border border-line object-contain"
                          />
                        ) : (
                          <span className="h-12 w-12 flex-none rounded-lg border border-line" />
                        )
                      ) : null}
                      <div>
                        <p className="font-bold">{item.product_name_snapshot}</p>
                        <p className="text-xs text-muted">Impressão 3D multicolor</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 text-right">{item.quantity} un</td>
                  <td className="py-2.5 text-right">{money(item.unit_price_snapshot)}</td>
                  <td className="py-2.5 text-right font-bold">{money(item.total_snapshot)}</td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>

      {isOrder ? (
        <div className="mb-6 flex justify-end">
          <div className="flex min-w-[260px] items-baseline justify-between gap-5 rounded-lg bg-ink px-4 py-3 text-white">
            <span>Total do pedido</span>
            <span className="font-display text-xl font-bold text-mint">{money(grandTotal)}</span>
          </div>
        </div>
      ) : (
        <div className="h-4" />
      )}

      <div className="mb-5 grid grid-cols-2 gap-5">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Pagamento</p>
          <p>{quote.payment_terms}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Entrega</p>
          <p>{quote.delivery_terms}</p>
        </div>
        {!isOrder ? (
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Validade</p>
            <p>{quote.validity_days} dias</p>
          </div>
        ) : null}
      </div>

      {quote.notes ? (
        <>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
            Observações
          </p>
          <p className="mb-6 whitespace-pre-wrap border-l-[3px] border-mint pl-3">{quote.notes}</p>
        </>
      ) : null}

      <div className="flex justify-between border-t border-line pt-3 text-[10.5px] text-muted">
        <span>{org.name} · impressão 3D sob encomenda</span>
        <span>
          {isOrder ? 'Pedido' : 'Orçamento'} {quoteNumber(quote)}
        </span>
      </div>
    </div>
  )
}
