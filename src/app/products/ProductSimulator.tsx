import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, type ReactNode } from 'react'
import { LoadingBlock } from '../../components/EmptyState'
import { Icon } from '../../components/icons'
import { Card, CardHeader } from '../../components/ui/Card'
import { getOperationProfile } from '../../lib/api/operationProfiles'
import type { Organization, Role } from '../../lib/api/organizations'
import { calculateQuoteTiers } from '../../lib/api/pricing'
import type { ProductWithFilaments } from '../../lib/api/products'
import { defaultSelectedQuantity, quote, tiers } from '../../lib/calc'
import { daysLabel, money, percent } from '../../lib/format'
import {
  buildPartSegments,
  toCalcProduct,
  toCalcProfile,
  type PartSegment,
} from '../../lib/products/calc'

type TierView = {
  qty: number
  price: number | null
  total: number | null
  days: string
  /** Fração de desconto sobre o preço da menor faixa (0.12 = −12%). */
  discount: number
}

type SimulatorView = {
  price: number | null
  total: number | null
  plates: number
  perPlate: number
  days: string
  messages: string[]
  rows: TierView[]
  /** Só owner/admin. */
  costs: { unitCost: number; profitU: number; breakEven: number; segments: PartSegment[] } | null
  /** Só operador. */
  retail: number | null
  waste: ReactNode
}

function discountFrom(base: number | null | undefined, price: number | null): number {
  return base && price != null ? Math.max(0, 1 - price / base) : 0
}

/** Simulador de preço da página do produto. owner/admin leem operation_profiles (RLS permite) e
 * rodam src/lib/calc no cliente, vendo a decomposição de custo; `operator` não lê essa tabela e usa
 * calculate_quote_tiers(), recebendo só preço/total/revenda/prazo — nunca custo ou margem.
 * Ver docs/04-motor-de-calculo.md. */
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
    return (
      <Card className="p-5 text-sm text-muted">
        Configure as faixas de quantidade em Configurações.
      </Card>
    )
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
      tierList={tierList}
      selected={selected}
      onSelect={setSelected}
    />
  )
}

type SimulatorProps = { tierList: number[]; selected: number; onSelect: (q: number) => void }

function OwnerSimulator({
  product,
  tierList,
  selected,
  onSelect,
}: SimulatorProps & { product: ProductWithFilaments }) {
  const { data: profile } = useQuery({
    queryKey: ['operation-profile', product.operation_profile_id],
    queryFn: () => getOperationProfile(product.operation_profile_id),
  })
  if (!profile) return <LoadingBlock label="Carregando simulador…" />

  const calcProduct = toCalcProduct(product)
  const calcProfile = toCalcProfile(profile)
  const q1 = quote(calcProduct, calcProfile, 1)
  const current = quote(calcProduct, calcProfile, selected)
  const view: SimulatorView = {
    price: current.price,
    total: current.total,
    plates: current.plates,
    perPlate: current.per,
    days: daysLabel(current.days, current.hours),
    messages: [...current.errors, ...current.warnings],
    rows: tierList.map((qty) => {
      const result = quote(calcProduct, calcProfile, qty)
      return {
        qty,
        price: result.price,
        total: result.total,
        days: daysLabel(result.days, result.hours),
        discount: discountFrom(q1.price, result.price),
      }
    }),
    costs: {
      unitCost: current.unitCost,
      profitU: current.profitU,
      breakEven: current.breakEven,
      segments: buildPartSegments(current.parts),
    },
    retail: null,
    waste: (
      <>
        <strong>{percent(q1.wastePct)}</strong> do filamento vira purga e torre imprimindo 1 unidade
        por mesa. Com {current.per} por mesa no pedido de {selected} un, cai para{' '}
        <strong>{percent(current.wastePct)}</strong>.
      </>
    ),
  }
  return <SimulatorPanel view={view} tierList={tierList} selected={selected} onSelect={onSelect} />
}

function OperatorSimulator({
  productId,
  tierList,
  selected,
  onSelect,
}: SimulatorProps & { productId: string }) {
  const { data: rows } = useQuery({
    queryKey: ['quote-tiers', productId, tierList],
    queryFn: () => calculateQuoteTiers(productId, tierList),
  })
  if (!rows) return <LoadingBlock label="Carregando simulador…" />

  const current = rows.find((row) => row.quantity === selected) ?? rows[0]
  const base = rows.find((row) => row.quantity === tierList[0])
  const view: SimulatorView = {
    price: current?.price ?? null,
    total: current?.total ?? null,
    plates: current?.plates ?? 0,
    perPlate: current?.per_plate ?? 0,
    days: current ? daysLabel(current.days, current.hours) : '—',
    messages: current ? [...current.errors, ...current.warnings] : [],
    rows: tierList.map((qty) => {
      const row = rows.find((r) => r.quantity === qty)
      return {
        qty,
        price: row?.price ?? null,
        total: row?.total ?? null,
        days: row ? daysLabel(row.days, row.hours) : '—',
        discount: discountFrom(base?.price, row?.price ?? null),
      }
    }),
    costs: null,
    retail: current?.retail ?? null,
    waste: (
      <>
        Com {current?.per_plate} por mesa no pedido de {selected} un,{' '}
        <strong>{percent(current?.waste_pct)}</strong> do filamento vira purga e torre.
      </>
    ),
  }
  return <SimulatorPanel view={view} tierList={tierList} selected={selected} onSelect={onSelect} />
}

function QuantitySegments({ tierList, selected, onSelect }: SimulatorProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Quantidade do pedido"
      className="no-scrollbar -mx-4 my-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:gap-1 lg:rounded-[10px] lg:bg-white/[0.06] lg:p-1"
    >
      {tierList.map((qty) => {
        const active = qty === selected
        return (
          <button
            key={qty}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onSelect(qty)}
            className={`h-11 min-w-[72px] shrink-0 rounded-xl px-4 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-mint lg:h-9 lg:min-w-0 lg:flex-1 lg:rounded-[7px] lg:px-2 lg:text-[13px] ${active ? 'bg-mint font-bold text-ink' : 'bg-white/[0.12] font-medium text-on-dark hover:text-white lg:bg-transparent'}`}
          >
            {qty} un
          </button>
        )
      })}
    </div>
  )
}

function SimulatorPanel({
  view,
  tierList,
  selected,
  onSelect,
}: SimulatorProps & { view: SimulatorView }) {
  const { costs } = view
  const mesas = `${view.plates} ${view.plates > 1 ? 'mesas' : 'mesa'} de ${view.perPlate}`
  return (
    <div aria-label="Simulador de preço" role="region" className="flex flex-col gap-4">
      <section className="rounded-2xl bg-ink p-4 text-white lg:p-[22px]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[11px] font-semibold tracking-[.08em] text-on-dark-2 uppercase lg:text-xs">
            Preço unitário sugerido
          </h2>
          <span className="hidden text-xs text-on-dark-2 lg:inline">Pedido de {selected} un</span>
        </div>
        <p
          className="mt-1.5 mb-0.5 font-display text-4xl leading-[1.1] font-bold tracking-tight lg:text-[40px]"
          aria-live="polite"
        >
          {money(view.price)}
        </p>
        <p className="text-[13px] text-on-dark-2">
          Total {money(view.total)} · {mesas} · prazo {view.days}
        </p>
        <QuantitySegments tierList={tierList} selected={selected} onSelect={onSelect} />
        <dl
          className={`grid gap-3 border-t border-white/10 pt-4 ${costs ? 'grid-cols-3' : 'grid-cols-1'}`}
        >
          {costs ? (
            <>
              <Metric label="Custo / un" value={money(costs.unitCost)} />
              <Metric label="Lucro / un" value={money(costs.profitU)} tone="text-mint" />
              <Metric label="Preço mínimo" value={money(costs.breakEven)} />
            </>
          ) : (
            <Metric label="Revenda sugerida" value={money(view.retail)} />
          )}
        </dl>
      </section>

      {costs ? <PartsCard segments={costs.segments} /> : null}

      <Card className="p-5">
        <CardHeader as="h3" title="Tabela B2B por quantidade" />
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="text-right text-xs text-muted">
              <th scope="col" className="pb-1.5 pl-1.5 text-left font-semibold">
                Pedido
              </th>
              <th scope="col" className="pb-1.5 font-semibold">
                Preço un.
              </th>
              <th scope="col" className="pb-1.5 font-semibold">
                Total
              </th>
              <th scope="col" className="pr-1.5 pb-1.5 font-semibold">
                Prazo
              </th>
            </tr>
          </thead>
          <tbody>
            {view.rows.map((row) => {
              const active = row.qty === selected
              return (
                <tr
                  key={row.qty}
                  aria-current={active ? 'true' : undefined}
                  className={`border-t border-divider text-right ${active ? 'bg-mint-tint' : ''}`}
                >
                  <td className={`py-2 pl-1.5 text-left ${active ? 'font-bold' : 'font-medium'}`}>
                    {row.qty} un
                  </td>
                  <td className="py-2">
                    {money(row.price)}
                    {row.discount > 0.005 ? (
                      <span className="ml-1 text-[11px] font-semibold text-link">
                        <span aria-hidden="true">−</span>
                        <span className="sr-only">desconto de </span>
                        {Math.round(row.discount * 100)}%
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2">{money(row.total)}</td>
                  <td className="py-2 pr-1.5 text-muted">{row.days}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>

      <WasteNotice messages={view.messages}>{view.waste}</WasteNotice>
    </div>
  )
}

function Metric({ label, value, tone = '' }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <dt className="text-[13px] text-on-dark-2 lg:text-xs">{label}</dt>
      <dd
        className={`mt-1 font-display text-[17px] font-bold lg:font-sans lg:text-base lg:font-semibold ${tone}`}
      >
        {value}
      </dd>
    </div>
  )
}

function PartsCard({ segments }: { segments: PartSegment[] }) {
  return (
    <Card className="p-5">
      <CardHeader
        as="h3"
        title="Como o preço é montado"
        subtitle="Por unidade, na quantidade selecionada"
      />
      <div
        aria-hidden="true"
        className="mb-3.5 flex h-2 gap-0.5 overflow-hidden rounded-full lg:h-3"
      >
        {segments.map((segment) => (
          <span
            key={segment.label}
            style={{ width: `${segment.fraction * 100}%`, background: segment.color }}
          />
        ))}
      </div>
      <ul>
        {segments.map((segment) => (
          <li
            key={segment.label}
            className="flex min-h-10 items-center gap-2.5 text-[15px] lg:min-h-0 lg:py-1.5 lg:text-[13px]"
          >
            <span
              aria-hidden="true"
              className="h-3 w-3 shrink-0 rounded"
              style={{ background: segment.color }}
            />
            <span className="flex-1">{segment.label}</span>
            <span className="w-12 text-right text-[13px] text-muted">
              {percent(segment.fraction)}
            </span>
            <span className="w-[76px] text-right font-semibold">{money(segment.value)}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function WasteNotice({ messages, children }: { messages: string[]; children: ReactNode }) {
  const warn = messages.length > 0
  return (
    <section
      aria-label="Desperdício de filamento"
      className={`flex items-start gap-3 rounded-[14px] border px-4 py-4 lg:px-[18px] ${warn ? 'border-[#f6d9b8] bg-[#fff8f0] text-[#5a2a09]' : 'border-line-soft bg-white text-muted'}`}
    >
      <Icon
        name="alert"
        size={20}
        className={`mt-px shrink-0 ${warn ? 'text-warn-dark' : 'text-muted'}`}
      />
      <div className="space-y-1.5 text-[13px] leading-normal">
        {messages.map((message) => (
          <p key={message}>{message}</p>
        ))}
        <p>
          <span className="font-semibold">Desperdício de filamento: </span>
          {children}
        </p>
      </div>
    </section>
  )
}
