import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { StatusBadge } from '../../../components/ui/Badge'
import { Card } from '../../../components/ui/Card'
import {
  QUOTE_STATUS_FLOW,
  QUOTE_STATUS_LABEL,
  isQuoteStatus,
  type QuoteStatus,
} from '../../../lib/quotes/status'

type StatusStepperProps = {
  status: string
  /** Só pedido pode ser cancelado. */
  isOrder: boolean
  busy: boolean
  onChange: (next: QuoteStatus) => void
}

const OUTCOME_TEXT: Record<string, string> = {
  rejected: 'O cliente recusou este documento.',
  expired: 'A validade deste documento terminou sem resposta.',
  cancelled: 'Este pedido foi cancelado.',
}

function stepClass(state: 'done' | 'current' | 'todo') {
  if (state === 'current') return 'bg-ink text-white'
  if (state === 'done') return 'bg-mint text-ink'
  return 'bg-divider text-muted'
}

/** Rascunho → Enviado → Aceito, clicável; rejeitado/expirado são desfechos fora do fluxo. */
export function StatusStepper({ status, isOrder, busy, onChange }: StatusStepperProps) {
  const current = isQuoteStatus(status) ? status : 'draft'
  const isOutcome = !QUOTE_STATUS_FLOW.includes(current)
  const currentIndex = QUOTE_STATUS_FLOW.indexOf(current)

  return (
    <Card className="p-4 sm:px-5">
      <ol aria-label="Etapas" className="m-0 flex list-none flex-wrap items-center gap-2 p-0">
        {QUOTE_STATUS_FLOW.map((step, index) => {
          const state = isOutcome
            ? index < 2
              ? 'done'
              : 'todo'
            : index < currentIndex
              ? 'done'
              : index === currentIndex
                ? 'current'
                : 'todo'
          const isLast = index === QUOTE_STATUS_FLOW.length - 1
          return (
            <li key={step} className="flex min-w-[120px] flex-1 items-center gap-2.5">
              <button
                type="button"
                disabled={busy || step === current}
                aria-current={state === 'current' ? 'step' : undefined}
                onClick={() => onChange(step)}
                className="flex min-h-11 items-center gap-2.5 rounded-lg text-[13px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark disabled:cursor-default"
              >
                <span
                  className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-xs font-bold ${stepClass(state)}`}
                >
                  {state === 'done' ? <Icon name="check" size={13} strokeWidth={3} /> : index + 1}
                </span>
                <span
                  className={
                    state === 'current' ? 'font-semibold text-ink' : 'font-medium text-muted'
                  }
                >
                  {QUOTE_STATUS_LABEL[step]}
                </span>
              </button>
              {isLast ? null : (
                <span
                  aria-hidden="true"
                  className={`h-0.5 flex-1 rounded-sm ${state === 'done' ? 'bg-mint' : 'bg-divider'}`}
                />
              )}
            </li>
          )
        })}
      </ol>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-divider pt-3">
        {isOutcome ? (
          <div
            role="status"
            className="flex flex-1 flex-wrap items-center gap-3 rounded-[10px] bg-subtle px-3 py-2"
          >
            <StatusBadge status={current} />
            <span className="min-w-0 flex-1 text-[13px] text-label">{OUTCOME_TEXT[current]}</span>
            {current === 'cancelled' ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => onChange('accepted')}
              >
                Reabrir pedido
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => onChange('sent')}
              >
                Voltar para Enviado
              </Button>
            )}
          </div>
        ) : (
          <>
            <Button size="sm" variant="danger" disabled={busy} onClick={() => onChange('rejected')}>
              Marcar como rejeitado
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => onChange('expired')}
            >
              Marcar como expirado
            </Button>
            {isOrder ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      'Cancelar este pedido? A comissão do vendedor, se ainda não foi paga, também é cancelada.',
                    )
                  )
                    onChange('cancelled')
                }}
              >
                Cancelar pedido
              </Button>
            ) : null}
          </>
        )}
      </div>
    </Card>
  )
}
