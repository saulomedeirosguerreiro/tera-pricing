import { useState } from 'react'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { StatusBadge } from '../../../components/ui/Badge'
import { Card, CardHeader } from '../../../components/ui/Card'
import {
  QUOTE_STATUS_FLOW,
  QUOTE_STATUS_LABEL,
  isQuoteStatus,
  type QuoteStatus,
} from '../../../lib/quotes/status'
import { useConfirm } from '../../../components/ui/ConfirmDialog'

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

type StepState = 'done' | 'current' | 'todo'

/** A pílula inteira é o botão: borda e fundo dizem que dá para clicar, o círculo marca a etapa. */
function pillClass(state: StepState) {
  if (state === 'current') return 'border-ink bg-ink font-semibold text-white'
  if (state === 'done')
    return 'border-mint bg-mint-tint font-medium text-ink hover:border-mint-dark hover:bg-mint-soft'
  return 'border-line-soft bg-white font-medium text-ink-2 hover:border-dash hover:bg-subtle'
}

function circleClass(state: StepState) {
  if (state === 'current') return 'bg-white text-ink'
  if (state === 'done') return 'bg-mint text-ink'
  return 'bg-divider text-muted'
}

/** Rascunho → Enviado → Aceito, clicável; rejeitado/expirado são desfechos fora do fluxo. */
export function StatusStepper({ status, isOrder, busy, onChange }: StatusStepperProps) {
  const confirm = useConfirm()
  const current = isQuoteStatus(status) ? status : 'draft'
  const isOutcome = !QUOTE_STATUS_FLOW.includes(current)
  const currentIndex = QUOTE_STATUS_FLOW.indexOf(current)
  // Qual etapa foi clicada: `busy` sozinho desabilita tudo sem dizer o que está salvando.
  // Derivado de `busy`, não guardado: ao terminar de salvar, a marca sai sozinha.
  const [clicked, setClicked] = useState<QuoteStatus | null>(null)
  const pending = busy ? clicked : null

  function goTo(next: QuoteStatus) {
    setClicked(next)
    onChange(next)
  }

  return (
    <Card className="p-4 sm:px-5">
      <CardHeader title="Situação" subtitle="Clique na etapa para atualizar" />
      <ol aria-label="Etapas" className="m-0 flex list-none flex-wrap items-center gap-2 p-0">
        {QUOTE_STATUS_FLOW.map((step, index) => {
          const state: StepState = isOutcome
            ? index < 2
              ? 'done'
              : 'todo'
            : index < currentIndex
              ? 'done'
              : index === currentIndex
                ? 'current'
                : 'todo'
          const isLast = index === QUOTE_STATUS_FLOW.length - 1
          const isCurrent = step === current
          // O rótulo visível é o nome da etapa; quem lê a tela (e o tooltip) ouve a ação.
          const action =
            currentIndex >= 0 && index < currentIndex
              ? `Voltar para ${QUOTE_STATUS_LABEL[step]}`
              : `Marcar como ${QUOTE_STATUS_LABEL[step]}`
          return (
            <li key={step} className="flex min-w-[150px] flex-1 items-center gap-2.5">
              <button
                type="button"
                disabled={busy || isCurrent}
                aria-current={state === 'current' ? 'step' : undefined}
                aria-label={isCurrent ? `Etapa atual: ${QUOTE_STATUS_LABEL[step]}` : action}
                aria-busy={pending === step || undefined}
                title={isCurrent ? undefined : action}
                onClick={() => goTo(step)}
                className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark disabled:cursor-default sm:min-h-[38px] ${pillClass(state)} ${pending === step ? 'animate-pulse' : ''}`}
              >
                <span
                  className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-xs font-bold ${circleClass(state)}`}
                >
                  {state === 'done' ? <Icon name="check" size={13} strokeWidth={3} /> : index + 1}
                </span>
                {QUOTE_STATUS_LABEL[step]}
              </button>
              {isLast ? null : (
                <span
                  aria-hidden="true"
                  className={`h-0.5 min-w-2 flex-1 rounded-sm ${state === 'done' ? 'bg-mint' : 'bg-divider'}`}
                />
              )}
            </li>
          )
        })}
      </ol>

      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-divider pt-3">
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
                  void confirm({
                    title: 'Cancelar este pedido?',
                    body: 'A comissão do vendedor, se ainda não foi paga, também é cancelada.',
                    confirmLabel: 'Cancelar pedido',
                    cancelLabel: 'Manter pedido',
                    danger: true,
                  }).then((ok) => {
                    if (ok) onChange('cancelled')
                  })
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
