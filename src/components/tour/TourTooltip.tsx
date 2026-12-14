import type { TooltipRenderProps } from 'react-joyride'
import { Button } from '../Button'
import { Icon } from '../icons'

/** Balão de cada passo do tour, no visual do Tera: progresso, título, texto e navegação. */
export function TourTooltip({
  index,
  size,
  isLastStep,
  step,
  controls,
  backProps,
  closeProps,
  primaryProps,
  skipProps,
  tooltipProps,
}: TooltipRenderProps) {
  const current = index + 1
  const percent = Math.round((current / size) * 100)

  return (
    <div
      {...tooltipProps}
      aria-labelledby="tour-title"
      aria-describedby="tour-body"
      // Esc encerra o tour (o padrão da biblioteca só pularia para o próximo passo).
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          controls.skip('button_close')
        }
      }}
      className="w-[min(360px,calc(100vw-32px))] rounded-2xl border border-line-soft bg-white p-5 text-ink shadow-float"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] font-semibold tracking-wider text-muted uppercase">
          Passo {current} de {size}
        </p>
        <button
          type="button"
          onClick={closeProps.onClick}
          aria-label="Encerrar o tour"
          title="Encerrar o tour"
          data-action={closeProps['data-action']}
          className="-mr-2 flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-divider hover:text-ink focus-visible:outline-2 focus-visible:outline-mint-dark"
        >
          <Icon name="close" size={18} />
        </button>
      </div>
      <div
        role="progressbar"
        aria-label="Progresso do tour"
        aria-valuemin={1}
        aria-valuemax={size}
        aria-valuenow={current}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-divider"
      >
        <div
          className="h-full rounded-full bg-mint transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${percent}%` }}
        />
      </div>

      {step.title ? (
        <h2 id="tour-title" className="mt-4 font-display text-lg font-bold tracking-tight">
          {step.title}
        </h2>
      ) : null}
      <div id="tour-body" className="mt-1.5 text-sm leading-relaxed text-label">
        {step.content}
      </div>

      <div className="mt-5 flex items-center gap-2">
        {index > 0 ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={backProps.onClick}
            data-action={backProps['data-action']}
          >
            <Icon name="chevronLeft" size={16} />
            Voltar
          </Button>
        ) : (
          <Button
            variant="plain"
            size="sm"
            className="px-0"
            onClick={skipProps.onClick}
            data-action={skipProps['data-action']}
          >
            Pular tour
          </Button>
        )}
        <span className="flex-1" />
        <Button
          size="sm"
          onClick={primaryProps.onClick}
          data-action={primaryProps['data-action']}
          autoFocus
        >
          {isLastStep ? (
            <>
              <Icon name="check" size={16} strokeWidth={2.2} />
              Concluir
            </>
          ) : (
            <>
              Próximo
              <Icon name="chevronRight" size={16} />
            </>
          )}
        </Button>
      </div>
    </div>
  )
}
