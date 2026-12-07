import { money } from '../../lib/format'
import type { WeekPoint } from '../../lib/dashboard/metrics'

const compactMoney = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
})

function barHeight(value: number, max: number): string {
  if (value <= 0 || max <= 0) return '0%'
  return `${Math.max(2, (value / max) * 100)}%`
}

function weekRange(weekStart: Date): string {
  const end = new Date(weekStart)
  end.setDate(end.getDate() + 6)
  const fmt = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
  return `${fmt(weekStart)} a ${fmt(end)}`
}

/**
 * Barras agrupadas por semana (orçado x aceito). O desenho é decorativo (aria-hidden); a mesma
 * informação está na tabela sr-only logo abaixo. Eixo Y começa em zero, com 3 referências.
 */
export function WeeklyChart({ weeks }: { weeks: WeekPoint[] }) {
  const max = Math.max(0, ...weeks.map((w) => w.budgeted))
  const empty = max === 0
  const ticks = [max, max / 2, 0]

  return (
    <div>
      <div aria-hidden="true" className="flex gap-3">
        <div className="relative h-[200px] w-12 shrink-0 text-right text-[11px] text-muted">
          {ticks.map((value, index) => (
            <span
              key={index}
              className="absolute right-0 -translate-y-1/2 tabular-nums"
              style={{ top: `${index * 50}%` }}
            >
              {value === 0 ? 'R$ 0' : compactMoney.format(value)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
            <span className="border-t border-divider" />
            <span className="border-t border-divider" />
            <span className="border-t border-line-soft" />
          </div>
          <div className="relative flex h-[200px] items-end gap-3 sm:gap-[18px]">
            {weeks.map((week) => (
              <div
                key={week.label}
                title={`${week.label} (${weekRange(week.weekStart)}): orçado ${money(week.budgeted)} · aceito ${money(week.accepted)}`}
                className="flex h-full flex-1 items-end justify-center gap-1"
              >
                <span
                  className="w-2/5 rounded-t bg-dash"
                  style={{ height: barHeight(week.budgeted, max) }}
                />
                <span
                  className="w-2/5 rounded-t bg-ink"
                  style={{ height: barHeight(week.accepted, max) }}
                />
              </div>
            ))}
            {empty ? (
              <p className="absolute inset-0 flex items-center justify-center text-sm text-muted">
                Sem orçamentos nas últimas 8 semanas.
              </p>
            ) : null}
          </div>
        </div>
      </div>
      <div aria-hidden="true" className="mt-2 flex gap-3 pl-[60px] sm:gap-[18px]">
        {weeks.map((week) => (
          <span key={week.label} className="flex-1 text-center text-[11px] text-muted">
            {week.label}
          </span>
        ))}
      </div>
      <div className="sr-only">
        <table>
          <caption>Orçado e aceito por semana, últimas 8 semanas</caption>
          <thead>
            <tr>
              <th scope="col">Semana</th>
              <th scope="col">Período</th>
              <th scope="col">Orçado</th>
              <th scope="col">Aceito</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week.label}>
                <th scope="row">{week.label}</th>
                <td>{weekRange(week.weekStart)}</td>
                <td>{money(week.budgeted)}</td>
                <td>{money(week.accepted)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Mini barras do card mobile: orçado das últimas semanas, a atual em destaque. */
export function MiniBars({ weeks }: { weeks: WeekPoint[] }) {
  const max = Math.max(0, ...weeks.map((w) => w.budgeted))
  return (
    <div
      role="img"
      aria-label={`Gráfico de barras: orçado nas últimas ${weeks.length} semanas, a semana atual em destaque`}
      className="mt-4 flex h-14 items-end gap-2"
    >
      {weeks.map((week, index) => (
        <span
          key={week.label}
          className={`flex-1 rounded ${index === weeks.length - 1 ? 'bg-mint-dark' : 'bg-line'}`}
          style={{ height: max === 0 ? '4%' : `${Math.max(4, (week.budgeted / max) * 100)}%` }}
        />
      ))}
    </div>
  )
}
