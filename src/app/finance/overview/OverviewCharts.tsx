import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { FlowBucket } from '../../../lib/finance/cashflow'
import { money } from '../../../lib/format'
import { CHART, SERIES, compactMoney } from './chartTheme'

const tick = { fill: CHART.axis, fontSize: 12 }

function TooltipBox({ title, rows }: { title: string; rows: [string, number, string?][] }) {
  return (
    <div className="rounded-lg border border-line-soft bg-white px-3 py-2 text-[13px] shadow-lg">
      <p className="mb-1 font-semibold text-ink">{title}</p>
      {rows.map(([label, value, color]) => (
        <p key={label} className="flex items-center justify-between gap-4 text-label">
          <span className="flex items-center gap-1.5">
            {color ? (
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-[3px]"
                style={{ background: color }}
              />
            ) : null}
            {label}
          </span>
          <span className="font-semibold text-ink tabular-nums">{money(value)}</span>
        </p>
      ))}
    </div>
  )
}

type TipProps<T> = { active?: boolean; payload?: readonly { payload?: T }[] }

function FlowTip({ active, payload }: TipProps<FlowBucket>) {
  const bucket = payload?.[0]?.payload
  if (!active || !bucket) return null
  return (
    <TooltipBox
      title={bucket.title}
      rows={[
        ['Entradas', bucket.inflow, SERIES.inflow],
        ['Saídas', bucket.outflow, SERIES.outflow],
        ['Resultado', bucket.net],
      ]}
    />
  )
}

/** Entradas × saídas por dia, semana ou mês. */
export function CashFlowChart({ data }: { data: FlowBucket[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={data}
        barGap={2}
        barCategoryGap="22%"
        margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
      >
        <CartesianGrid stroke={CHART.grid} vertical={false} />
        <XAxis
          dataKey="label"
          tick={tick}
          tickLine={false}
          axisLine={{ stroke: CHART.grid }}
          minTickGap={16}
        />
        <YAxis
          tick={tick}
          tickLine={false}
          axisLine={false}
          width={56}
          tickFormatter={compactMoney}
        />
        <Tooltip content={<FlowTip />} cursor={{ fill: CHART.cursor }} />
        <Bar
          dataKey="inflow"
          name="Entradas"
          fill={SERIES.inflow}
          radius={[4, 4, 0, 0]}
          maxBarSize={22}
          isAnimationActive={false}
        />
        <Bar
          dataKey="outflow"
          name="Saídas"
          fill={SERIES.outflow}
          radius={[4, 4, 0, 0]}
          maxBarSize={22}
          isAnimationActive={false}
        />
      </BarChart>
    </ResponsiveContainer>
  )
}

export type BalanceRow = {
  date: string
  label: string
  /** Saldo real no fim do dia (até hoje). */
  actual: number | null
  /** Saldo previsto (de hoje em diante). */
  projected: number | null
}

function BalanceTip({ active, payload }: TipProps<BalanceRow>) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  const [y, m, d] = row.date.split('-')
  return (
    <TooltipBox
      title={`${d}/${m}/${y}`}
      rows={
        row.actual != null
          ? [['Saldo', row.actual, SERIES.balance]]
          : [['Saldo previsto', row.projected ?? 0, SERIES.balance]]
      }
    />
  )
}

/** Saldo das contas: realizado (linha cheia) e previsto (tracejada), na mesma escala. */
export function BalanceChart({
  data,
  today,
  firstNegative,
}: {
  data: BalanceRow[]
  today: string
  firstNegative: string | null
}) {
  const values = data.flatMap((row) => [row.actual, row.projected]).filter((v) => v != null)
  const crossesZero = Math.min(...values) < 0
  const negative = data.find((row) => row.date === firstNegative)
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 18, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={CHART.grid} vertical={false} />
        <XAxis
          dataKey="date"
          tick={tick}
          tickLine={false}
          axisLine={{ stroke: CHART.grid }}
          minTickGap={36}
          tickFormatter={(date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`}
        />
        <YAxis
          tick={tick}
          tickLine={false}
          axisLine={false}
          width={56}
          tickFormatter={compactMoney}
        />
        <Tooltip content={<BalanceTip />} cursor={{ stroke: CHART.axis, strokeDasharray: '3 3' }} />
        {crossesZero ? <ReferenceLine y={0} stroke={CHART.axis} strokeWidth={1} /> : null}
        <ReferenceLine
          x={today}
          stroke={CHART.axis}
          strokeDasharray="2 4"
          label={{ value: 'Hoje', position: 'top', fill: CHART.axis, fontSize: 12 }}
        />
        <Line
          dataKey="actual"
          name="Realizado"
          stroke={SERIES.balance}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }}
          isAnimationActive={false}
        />
        <Line
          dataKey="projected"
          name="Previsto"
          stroke={SERIES.balance}
          strokeWidth={2}
          strokeDasharray="6 4"
          dot={false}
          activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }}
          isAnimationActive={false}
        />
        {negative ? (
          <ReferenceDot
            x={negative.date}
            y={negative.projected ?? 0}
            r={5}
            fill={CHART.critical}
            stroke="#fff"
            strokeWidth={2}
          />
        ) : null}
      </LineChart>
    </ResponsiveContainer>
  )
}
