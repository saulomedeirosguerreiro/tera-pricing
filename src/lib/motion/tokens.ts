import type { Transition } from 'motion/react'

/** Durações em segundos: saída sempre mais curta que a entrada. */
export const DURATION = { fast: 0.12, exit: 0.15, base: 0.2 } as const

export const EASE_OUT = [0.22, 1, 0.36, 1] as const

export const enterTransition: Transition = { duration: DURATION.base, ease: EASE_OUT }
export const exitTransition: Transition = { duration: DURATION.exit, ease: 'easeIn' }

/** Mola curta e sem quique para indicadores que deslizam (item ativo do menu, abas). */
export const slideSpring: Transition = { type: 'spring', stiffness: 520, damping: 42, mass: 0.8 }

export const TAP_SCALE = { scale: 0.94 } as const
