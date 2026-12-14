import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { EVENTS, Joyride, STATUS, type EventData, type Step } from 'react-joyride'
import { useNavigate } from 'react-router'
import { useBilling } from '../../app/billing/useBilling'
import { useAuth } from '../../lib/auth/AuthProvider'
import { useOrg } from '../../lib/org/OrgProvider'
import { tourStepsFor, tourTarget, type TourStepDef } from '../../lib/tour/steps'
import { TourContext } from '../../lib/tour/tourContext'
import { readTour, saveTour, shouldOfferTour, type TourStatus } from '../../lib/tour/tourState'
import { useIsDesktop } from '../../lib/useBreakpoint'
import { TourTooltip } from './TourTooltip'
import { TourWelcome } from './TourWelcome'
import { track } from '../../lib/analytics/ga'

/** Quanto esperar a página nova montar o alvo do passo antes de desistir dele. */
const TARGET_WAIT_MS = 3000

/** Espera até `find` achar algo (ou o tempo acabar: aí o Joyride pula o passo sem alvo). */
function waitFor(find: () => Element | null, timeout = TARGET_WAIT_MS): Promise<void> {
  return new Promise((resolve) => {
    const startedAt = Date.now()
    const tick = () => {
      if (find() || Date.now() - startedAt >= timeout) resolve()
      else setTimeout(tick, 50)
    }
    tick()
  })
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Tour guiado do app: oferece a boas-vindas a quem ainda não viu, conduz os passos trocando de
 * página quando preciso e grava o resultado no usuário (ver docs/10-tour-guiado.md).
 */
export function TourProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const { session } = useAuth()
  const { activeMembership } = useOrg()
  const { access } = useBilling()
  const isDesktop = useIsDesktop()
  const role = activeMembership?.role

  // Boas-vindas aberta à mão (Perfil), além da oferta automática.
  const [welcomeRequested, setWelcomeRequested] = useState(false)
  const [running, setRunning] = useState(false)
  // Cada início remonta o Joyride: sempre começa do passo 1, com o roteiro do layout da hora.
  const [runId, setRunId] = useState(0)
  const [defs, setDefs] = useState<TourStepDef[]>([])
  // Já decidido nesta sessão do navegador: não reabre mesmo que a gravação no Supabase falhe.
  const [decided, setDecided] = useState(false)

  const user = session?.user
  // Com o app bloqueado pela assinatura o painel de bloqueio tem a vez: nada de tour.
  const allowed = !!access?.allowed
  const offered = !decided && !running && !!user && allowed && shouldOfferTour(readTour(user))
  const welcomeOpen = welcomeRequested || offered

  const record = useCallback((status: TourStatus) => {
    setDecided(true)
    saveTour(status).catch(() => {
      // Sem rede ou sessão expirada: vale só nesta sessão; a boas-vindas volta numa próxima.
    })
  }, [])

  const start = useCallback(() => {
    setDecided(true)
    setWelcomeRequested(false)
    setDefs(tourStepsFor(role, isDesktop ? 'desktop' : 'mobile'))
    setRunId((id) => id + 1)
    setRunning(true)
    track('tutorial_begin')
  }, [role, isDesktop])

  const openWelcome = useCallback(() => setWelcomeRequested(true), [])

  const steps = useMemo<Step[]>(
    () =>
      defs.map((def) => {
        const selector = tourTarget(def.target)
        return {
          id: def.id,
          target: selector,
          title: def.title,
          content: def.body,
          placement: def.placement,
          data: def,
          // Abre a página do passo e espera o alvo dela aparecer (não o da página anterior).
          before: async () => {
            if (window.location.pathname !== def.route) {
              const previous = document.querySelector(selector)
              void navigate(def.route)
              await waitFor(() => {
                const el = document.querySelector(selector)
                return el && el !== previous ? el : null
              })
            } else {
              await waitFor(() => document.querySelector(selector))
            }
          },
        }
      }),
    [defs, navigate],
  )

  function onEvent(data: EventData) {
    if (data.type !== EVENTS.TOUR_END) return
    setRunning(false)
    const finished = data.status === STATUS.FINISHED
    if (finished) track('tutorial_complete')
    else track('tutorial_skip', { step: data.index + 1 })
    record(finished ? 'completed' : 'skipped')
  }

  const value = useMemo(() => ({ start, openWelcome, running }), [start, openWelcome, running])
  const reducedMotion = running && prefersReducedMotion()

  return (
    <TourContext.Provider value={value}>
      {children}
      <TourWelcome
        open={welcomeOpen}
        stepCount={tourStepsFor(role, isDesktop ? 'desktop' : 'mobile').length}
        onStart={start}
        onLater={() => {
          setWelcomeRequested(false)
          record('snoozed')
        }}
        onSkip={() => {
          track('tutorial_skip', { step: 0 })
          setWelcomeRequested(false)
          record('skipped')
        }}
      />
      {running ? (
        <Joyride
          key={runId}
          run
          continuous
          steps={steps}
          onEvent={onEvent}
          tooltipComponent={TourTooltip}
          locale={{
            back: 'Voltar',
            close: 'Encerrar',
            last: 'Concluir',
            next: 'Próximo',
            skip: 'Pular tour',
          }}
          options={{
            skipBeacon: true,
            closeButtonAction: 'skip',
            dismissKeyAction: false,
            overlayClickAction: false,
            blockTargetInteraction: true,
            overlayColor: 'rgba(10, 22, 51, 0.55)',
            primaryColor: '#0a1633',
            spotlightRadius: 14,
            spotlightPadding: 6,
            arrowColor: '#ffffff',
            zIndex: 1000,
            beforeTimeout: TARGET_WAIT_MS + 1000,
            scrollDuration: reducedMotion ? 0 : 300,
            scrollOffset: 96,
          }}
        />
      ) : null}
    </TourContext.Provider>
  )
}
