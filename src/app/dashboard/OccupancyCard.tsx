/**
 * Card navy de ocupação. `fraction` é o valor real (pode passar de 1): a barra limita a 100%,
 * o número mostra o verdadeiro. null = ainda calculando ou indisponível.
 */
export function OccupancyCard({
  fraction,
  days,
  periodDays,
}: {
  fraction: number | null
  days: number
  periodDays: number
}) {
  const percent = fraction == null ? null : Math.round(fraction * 100)
  const barPercent = percent == null ? 0 : Math.min(100, percent)
  const label = 'Ocupação das impressoras'
  const daysText = days.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

  return (
    <div className="col-span-2 rounded-2xl bg-ink px-4 py-4 text-white lg:col-span-1 lg:rounded-[14px] lg:px-5 lg:py-[18px]">
      <div className="flex items-baseline justify-between lg:block">
        <p className="text-[13px] font-medium text-on-dark">{label}</p>
        <p className="font-display text-[15px] font-bold tracking-tight lg:mt-2 lg:text-[28px] lg:leading-tight">
          {percent == null ? '—' : `${percent}%`}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent == null ? undefined : barPercent}
        aria-valuetext={percent == null ? 'Indisponível' : `${percent}%`}
        className="mt-2 h-2 rounded-full bg-white/15 lg:mt-2.5 lg:h-1.5"
      >
        <div className="h-full rounded-full bg-mint" style={{ width: `${barPercent}%` }} />
      </div>
      <p className="mt-2 text-xs text-on-dark-2">
        {percent == null
          ? 'Calculando dias de máquina…'
          : `${daysText} de ${periodDays} dias de máquina em pedidos aceitos`}
      </p>
    </div>
  )
}
