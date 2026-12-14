import { createContext, useContext } from 'react'

export type TourControls = {
  /** Começa o tour do primeiro passo (também serve para refazer). */
  start: () => void
  /** Abre de novo a tela de boas-vindas. */
  openWelcome: () => void
  /** O tour está na tela agora. */
  running: boolean
}

const noop = () => {}

/** Fora do app (telas de entrada, testes isolados) o tour simplesmente não existe. */
export const TourContext = createContext<TourControls>({
  start: noop,
  openWelcome: noop,
  running: false,
})

export function useTour(): TourControls {
  return useContext(TourContext)
}
