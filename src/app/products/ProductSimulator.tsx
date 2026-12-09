import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { LoadingBlock } from '../../components/EmptyState'
import { Icon } from '../../components/icons'
import { Card, CardHeader } from '../../components/ui/Card'
import { getOperationProfile } from '../../lib/api/operationProfiles'
import type { Role } from '../../lib/api/organizations'
import { calculateQuoteTiers } from '../../lib/api/pricing'
import type { ProductWithFilaments } from '../../lib/api/products'
import { quote } from '../../lib/calc'
import { daysLabel, money, percent } from '../../lib/format'
import {
  buildPartSegments,
  toCalcProduct,
  toCalcProfile,
  type PartSegment,
} from '../../lib/products/calc'

type SimulatorView = {
  price: number | null
  total: number | null
  days: string
  messages: string[]
  /** Só owner/admin. */
  costs: { unitCost: number; profitU: number; breakEven: number; segments: PartSegment[] } | null
  /** Só operador. */
  retail: number | null
  wastePct: number
}

/** Simulador de preço da página do produto. owner/admin leem operation_profiles (RLS permite) e
 * rodam src/lib/calc no cliente, vendo a decomposição de custo; `operator` não lê essa tabela e usa
 * calculate_quote_tiers(), recebendo só preço/total/revenda/prazo — nunca custo ou margem.
 * Ver docs/04-motor-de-calculo.md. */
export function ProductSimulator({ product, role }: { product: ProductWithFilaments; role: Role }) {
  return role === 'operator' ? (
    <OperatorSimulator productId={product.id} />
  ) : (
    <OwnerSimulator product={product} />
  )
}

function OwnerSimulator({ product }: { product: ProductWithFilaments }) {
  const { data: profile } = useQuery({
    queryKey: ['operation-profile', product.operation_profile_id],
    queryFn: () => getOperationProfile(product.operation_profile_id),
  })
  if (!profile) return <LoadingBlock label="Carregando simulador…" />

  const calcProduct = toCalcProduct(product)
  const calcProfile = toCalcProfile(profile)
  const result = quote(calcProduct, calcProfile, 1)
  const view: SimulatorView = {
    price: result.price,
    total: result.total,
    days: daysLabel(result.days, result.hours),
    messages: [...result.errors, ...result.warnings],
    costs: {
      unitCost: result.unitCost,
      profitU: result.profitU,
      breakEven: result.breakEven,
      segments: buildPartSegments(result.parts),
    },
    retail: null,
    wastePct: result.wastePct,
  }
  return <SimulatorPanel view={view} />
}

function OperatorSimulator({ productId }: { productId: string }) {
  const { data: rows } = useQuery({
    queryKey: ['quote-tiers', productId],
    queryFn: () => calculateQuoteTiers(productId, [1]),
  })
  if (!rows) return <LoadingBlock label="Carregando simulador…" />

  const current = rows[0]
  const view: SimulatorView = {
    price: current?.price ?? null,
    total: current?.total ?? null,
    days: current ? daysLabel(current.days, current.hours) : '—',
    messages: current ? [...current.errors, ...current.warnings] : [],
    costs: null,
    retail: current?.retail ?? null,
    wastePct: current?.waste_pct ?? 0,
  }
  return <SimulatorPanel view={view} />
}

function SimulatorPanel({ view }: { view: SimulatorView }) {
  const { costs } = view
  return (
    <div aria-label="Simulador de preço" role="region" className="flex flex-col gap-4">
      <section className="rounded-2xl bg-ink p-4 text-white lg:p-[22px]">
        <h2 className="text-[11px] font-semibold tracking-[.08em] text-on-dark-2 uppercase lg:text-xs">
          Preço unitário sugerido
        </h2>
        <p
          className="mt-1.5 mb-0.5 font-display text-4xl leading-[1.1] font-bold tracking-tight lg:text-[40px]"
          aria-live="polite"
        >
          {money(view.price)}
        </p>
        <p className="text-[13px] text-on-dark-2">prazo {view.days}</p>
        <dl
          className={`mt-4 grid gap-3 border-t border-white/10 pt-4 ${costs ? 'grid-cols-3' : 'grid-cols-1'}`}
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

      <WasteNotice messages={view.messages}>
        <strong>{percent(view.wastePct)}</strong> do filamento vira purga e torre (desperdício de
        troca de cor).
      </WasteNotice>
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
      <CardHeader as="h3" title="Como o preço é montado" subtitle="Por unidade" />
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
