import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { getOperationProfile, type OperationProfile } from '../../lib/api/operationProfiles'
import type { Organization, Role } from '../../lib/api/organizations'
import { calculateQuoteTiers, type QuoteTierRow } from '../../lib/api/pricing'
import type { ProductWithFilaments } from '../../lib/api/products'
import {
  defaultSelectedQuantity,
  quote,
  tiers,
  type CalcProduct,
  type CalcProfile,
  type CalcQuoteResult,
} from '../../lib/calc'
import { daysLabel, money, percent } from '../../lib/format'

/** `slice_time_minutes`/`prep_time_minutes` are DB GENERATED columns typed nullable by the
 * generator (no explicit NOT NULL on a generated column) even though parse_duration_minutes()
 * never actually returns null for the NOT NULL raw text columns that feed it — `?? 0` is just a
 * type-level safety net, not an expected runtime case. */
function toCalcProduct(product: ProductWithFilaments): CalcProduct {
  return {
    units_in_slice: product.units_in_slice,
    max_per_plate: product.max_per_plate,
    slice_time_minutes: product.slice_time_minutes ?? 0,
    prep_time_minutes: product.prep_time_minutes ?? 0,
    color_changes: product.color_changes,
    post_processing_min: product.post_processing_min,
    packaging_cost: product.packaging_cost,
    filaments: product.filaments.map((f) => ({
      model_grams: f.model_grams,
      support_grams: f.support_grams,
      purge_grams: f.purge_grams,
      tower_grams: f.tower_grams,
      price_per_kg: f.price_per_kg,
    })),
  }
}

/** The generated OperationProfile type widens the CHECK-constrained `price_mode`/`tax_on_top`
 * columns to plain `string` (Postgres CHECK constraints aren't reflected as literal types), so
 * this narrows them back to the union CalcProfile expects. */
function toCalcProfile(profile: OperationProfile): CalcProfile {
  return {
    filament_price_kg: profile.filament_price_kg,
    kwh_price: profile.kwh_price,
    printer_watts: profile.printer_watts,
    printer_price: profile.printer_price,
    printer_life_hours: profile.printer_life_hours,
    maintenance_hour: profile.maintenance_hour,
    swap_seconds: profile.swap_seconds,
    machines: profile.machines,
    hours_per_day: profile.hours_per_day,
    labor_rate_hour: profile.labor_rate_hour,
    plate_setup_min: profile.plate_setup_min,
    order_setup_min: profile.order_setup_min,
    fail_rate_pct: profile.fail_rate_pct,
    price_mode: profile.price_mode === 'margin' ? 'margin' : 'cascade',
    guard_pct: profile.guard_pct,
    profit_pct: profile.profit_pct,
    tax_on_top: profile.tax_on_top === 'yes' ? 'yes' : 'no',
    margin_pct: profile.margin_pct,
    tax_pct: profile.tax_pct,
    fees_pct: profile.fees_pct,
    commission_pct: profile.commission_pct,
    round_step: profile.round_step,
    reseller_markup: profile.reseller_markup,
  }
}

const PART_LABELS: Record<keyof CalcQuoteResult['parts'], string> = {
  material: 'Filamento na peça',
  waste: 'Purga e torre (trocas de cor)',
  energy: 'Energia',
  machine: 'Desgaste da máquina',
  labor: 'Mão de obra',
  packaging: 'Embalagem',
  failure: 'Reserva para falhas',
  taxes: 'Impostos e taxas',
  guard: 'Garantia',
  profit: 'Lucro',
}

/** Suggested-price simulator for a product's detail page. `owner`/`admin` read
 * operation_profiles directly (RLS allows it) and run src/lib/calc client-side, so they also see
 * the full cost breakdown; `operator` cannot read that table at all, so they go through
 * calculate_quote_tiers() instead and only ever see price/total/retail/timing — never cost or
 * margin. See docs/04-motor-de-calculo.md. */
export function ProductSimulator({
  product,
  role,
  organization,
}: {
  product: ProductWithFilaments
  role: Role
  organization: Organization
}) {
  const tierList = useMemo(() => tiers(organization.quantity_tiers), [organization.quantity_tiers])
  const [selected, setSelected] = useState(() => defaultSelectedQuantity(tierList))

  if (tierList.length === 0) {
    return <p className="text-sm text-muted">Configure as faixas de quantidade em Configurações.</p>
  }

  return role === 'operator' ? (
    <OperatorSimulator
      productId={product.id}
      tierList={tierList}
      selected={selected}
      onSelect={setSelected}
    />
  ) : (
    <OwnerSimulator
      product={product}
      operationProfileId={product.operation_profile_id}
      tierList={tierList}
      selected={selected}
      onSelect={setSelected}
    />
  )
}

function QuantityPicker({
  tierList,
  selected,
  onSelect,
}: {
  tierList: number[]
  selected: number
  onSelect: (q: number) => void
}) {
  return (
    <label className="flex items-center gap-2 text-xs font-medium text-muted">
      Pedido de
      <select
        className="rounded-lg border border-line bg-white px-2 py-1 text-sm text-ink"
        value={selected}
        onChange={(e) => onSelect(Number(e.target.value))}
      >
        {tierList.map((q) => (
          <option key={q} value={q}>
            {q} un
          </option>
        ))}
      </select>
    </label>
  )
}

function OwnerSimulator({
  product,
  operationProfileId,
  tierList,
  selected,
  onSelect,
}: {
  product: ProductWithFilaments
  operationProfileId: string
  tierList: number[]
  selected: number
  onSelect: (q: number) => void
}) {
  const { data: profile } = useQuery({
    queryKey: ['operation-profile', operationProfileId],
    queryFn: () => getOperationProfile(operationProfileId),
  })

  if (!profile) return <p className="text-sm text-muted">Carregando simulador…</p>

  const calcProduct = toCalcProduct(product)
  const calcProfile = toCalcProfile(profile)
  const q1 = quote(calcProduct, calcProfile, 1)
  const current = quote(calcProduct, calcProfile, selected)
  const rows = tierList.map((qty) => ({ qty, result: quote(calcProduct, calcProfile, qty) }))

  const partsTotal =
    (Object.keys(PART_LABELS) as (keyof typeof PART_LABELS)[]).reduce(
      (acc, key) => acc + Math.max(0, current.parts[key]),
      0,
    ) || 1

  return (
    <div className="space-y-5">
      {[...current.errors, ...current.warnings].map((msg) => (
        <p key={msg} className="rounded-lg border border-warn/40 bg-warn/10 p-3 text-xs text-ink">
          {msg}
        </p>
      ))}

      <section className="rounded-2xl bg-ink p-5 text-white">
        <div className="flex items-center justify-between">
          <p className="text-xs uppercase tracking-wide text-white/60">Preço unitário sugerido</p>
          <QuantityPicker tierList={tierList} selected={selected} onSelect={onSelect} />
        </div>
        <p className="mt-1 font-display text-3xl font-bold">{money(current.price)}</p>
        <p className="text-xs text-white/60">
          Total do pedido {money(current.total)} · {current.plates}{' '}
          {current.plates > 1 ? 'mesas' : 'mesa'} de até {current.per} un
        </p>
        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-white/10 pt-4 text-sm">
          <div>
            <p className="text-xs text-white/60">Custo por unidade</p>
            <p className="font-semibold">{money(current.unitCost)}</p>
          </div>
          <div>
            <p className="text-xs text-white/60">Lucro por unidade</p>
            <p className="font-semibold text-mint">{money(current.profitU)}</p>
          </div>
          <div>
            <p className="text-xs text-white/60">Preço mínimo</p>
            <p className="font-semibold">{money(current.breakEven)}</p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-card p-5">
        <h3 className="mb-3 text-sm font-semibold text-ink">Tabela B2B por quantidade</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="pb-2">Pedido</th>
              <th className="pb-2 text-right">Preço un.</th>
              <th className="pb-2 text-right">Total</th>
              <th className="pb-2 text-right">Mesas</th>
              <th className="pb-2 text-right">Prazo</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ qty, result }) => {
              const discount = q1.price > 0 ? 1 - result.price / q1.price : 0
              return (
                <tr
                  key={qty}
                  className={`border-t border-line/60 ${qty === selected ? 'bg-ice' : ''}`}
                >
                  <td className="py-1.5">{qty} un</td>
                  <td className="py-1.5 text-right">
                    {money(result.price)}
                    {discount > 0.005 ? (
                      <span className="ml-1 text-xs font-semibold text-mint-dark">
                        −{Math.round(discount * 100)}%
                      </span>
                    ) : null}
                  </td>
                  <td className="py-1.5 text-right">{money(result.total)}</td>
                  <td className="py-1.5 text-right">
                    {result.plates} × {result.per}
                  </td>
                  <td className="py-1.5 text-right">{daysLabel(result.days, result.hours)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>

      <section className="rounded-2xl border border-line bg-card p-5">
        <h3 className="mb-3 text-sm font-semibold text-ink">
          Como o preço é montado (por unidade)
        </h3>
        <table className="w-full text-sm">
          <tbody>
            {(Object.keys(PART_LABELS) as (keyof typeof PART_LABELS)[])
              .filter((key) => Math.abs(current.parts[key]) >= 0.005)
              .map((key) => (
                <tr key={key} className="border-t border-line/60">
                  <td className="py-1.5">{PART_LABELS[key]}</td>
                  <td className="py-1.5 text-right text-xs text-muted">
                    {percent(current.parts[key] / partsTotal)}
                  </td>
                  <td className="py-1.5 text-right font-medium">{money(current.parts[key])}</td>
                </tr>
              ))}
            <tr className="border-t border-line font-semibold">
              <td className="py-1.5">Preço por unidade</td>
              <td className="py-1.5 text-right text-xs text-muted">100%</td>
              <td className="py-1.5 text-right">{money(current.price)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="rounded-2xl border border-line bg-card p-5">
        <h3 className="mb-2 text-sm font-semibold text-ink">Desperdício de filamento</h3>
        <p className="text-xs text-muted">
          <span className="font-display text-xl font-bold text-warn">{percent(q1.wastePct)}</span>{' '}
          vira purga e torre imprimindo 1 unidade por mesa. Com {current.per} por mesa no pedido de{' '}
          {selected} un, cai para{' '}
          <span className="font-display text-xl font-bold text-mint-dark">
            {percent(current.wastePct)}
          </span>
          .
        </p>
      </section>
    </div>
  )
}

function OperatorSimulator({
  productId,
  tierList,
  selected,
  onSelect,
}: {
  productId: string
  tierList: number[]
  selected: number
  onSelect: (q: number) => void
}) {
  const { data: rows } = useQuery({
    queryKey: ['quote-tiers', productId, tierList],
    queryFn: () => calculateQuoteTiers(productId, tierList),
  })

  if (!rows) return <p className="text-sm text-muted">Carregando simulador…</p>

  const current = rows.find((r) => r.quantity === selected) ?? rows[0]
  const base = rows.find((r) => r.quantity === tierList[0])

  return (
    <div className="space-y-5">
      {current
        ? [...current.errors, ...current.warnings].map((msg) => (
            <p
              key={msg}
              className="rounded-lg border border-warn/40 bg-warn/10 p-3 text-xs text-ink"
            >
              {msg}
            </p>
          ))
        : null}

      <section className="rounded-2xl bg-ink p-5 text-white">
        <div className="flex items-center justify-between">
          <p className="text-xs uppercase tracking-wide text-white/60">Preço unitário sugerido</p>
          <QuantityPicker tierList={tierList} selected={selected} onSelect={onSelect} />
        </div>
        <p className="mt-1 font-display text-3xl font-bold">{money(current?.price)}</p>
        <p className="text-xs text-white/60">
          Total do pedido {money(current?.total)} · {current?.plates}{' '}
          {current && current.plates > 1 ? 'mesas' : 'mesa'} de até {current?.per_plate} un
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 text-sm">
          <div>
            <p className="text-xs text-white/60">Revenda sugerida</p>
            <p className="font-semibold">{money(current?.retail)}</p>
          </div>
          <div>
            <p className="text-xs text-white/60">Prazo de produção</p>
            <p className="font-semibold">
              {current ? daysLabel(current.days, current.hours) : '—'}
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-card p-5">
        <h3 className="mb-3 text-sm font-semibold text-ink">Tabela B2B por quantidade</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="pb-2">Pedido</th>
              <th className="pb-2 text-right">Preço un.</th>
              <th className="pb-2 text-right">Total</th>
              <th className="pb-2 text-right">Mesas</th>
              <th className="pb-2 text-right">Prazo</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row: QuoteTierRow) => {
              const discount = base?.price && row.price != null ? 1 - row.price / base.price : 0
              return (
                <tr
                  key={row.quantity}
                  className={`border-t border-line/60 ${row.quantity === selected ? 'bg-ice' : ''}`}
                >
                  <td className="py-1.5">{row.quantity} un</td>
                  <td className="py-1.5 text-right">
                    {money(row.price)}
                    {discount > 0.005 ? (
                      <span className="ml-1 text-xs font-semibold text-mint-dark">
                        −{Math.round(discount * 100)}%
                      </span>
                    ) : null}
                  </td>
                  <td className="py-1.5 text-right">{money(row.total)}</td>
                  <td className="py-1.5 text-right">
                    {row.plates} × {row.per_plate}
                  </td>
                  <td className="py-1.5 text-right">{daysLabel(row.days, row.hours)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>

      <section className="rounded-2xl border border-line bg-card p-5">
        <h3 className="mb-2 text-sm font-semibold text-ink">Desperdício de filamento</h3>
        <p className="text-xs text-muted">
          Com {current?.per_plate} por mesa no pedido de {selected} un,{' '}
          <span className="font-display text-xl font-bold text-mint-dark">
            {percent(current?.waste_pct)}
          </span>{' '}
          do filamento vira purga e torre.
        </p>
      </section>
    </div>
  )
}
