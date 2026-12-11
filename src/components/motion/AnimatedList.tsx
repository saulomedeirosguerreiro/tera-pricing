import { AnimatePresence, useIsPresent, type HTMLMotionProps } from 'motion/react'
import * as m from 'motion/react-m'
import type { ElementType, ReactNode } from 'react'
import { enterTransition, exitTransition } from '../../lib/motion/tokens'

/**
 * Envolve os itens de uma lista para animar entrada e saída. `initial={false}`: o que já está na
 * tela no primeiro render não anima, só o que muda depois.
 */
export function AnimatedList({
  children,
  mode,
  resetKey,
}: {
  children: ReactNode
  mode?: 'sync' | 'popLayout' | 'wait'
  /**
   * Assinatura dos filtros da lista. Quando muda, a lista troca de uma vez, sem animar: só
   * inclusões e remoções dentro do mesmo filtro animam.
   */
  resetKey?: string
}) {
  return (
    <AnimatePresence key={resetKey} initial={false} mode={mode}>
      {children}
    </AnimatePresence>
  )
}

const collapse = {
  hidden: { opacity: 0, height: 0, overflow: 'hidden' },
  shown: {
    opacity: 1,
    height: 'auto',
    transition: enterTransition,
    transitionEnd: { overflow: 'visible' },
  },
  gone: { opacity: 0, height: 0, overflow: 'hidden', transition: exitTransition },
} as const

const fade = {
  hidden: { opacity: 0 },
  shown: { opacity: 1, transition: enterTransition },
  gone: { opacity: 0, transition: exitTransition },
} as const

const pop = {
  hidden: { opacity: 0, scale: 0.85 },
  shown: { opacity: 1, scale: 1, transition: enterTransition },
  gone: { opacity: 0, scale: 0.85, transition: exitTransition },
} as const

const presence = { initial: 'hidden', animate: 'shown', exit: 'gone' } as const

/**
 * Item de lista (`li`) que abre e fecha em altura + opacidade. Enquanto sai fica `inert`: não
 * recebe foco nem clique. `exitless` anima só a entrada (campos registrados por índice no form).
 */
export function AnimatedItem({
  as = 'li',
  exitless = false,
  ...props
}: HTMLMotionProps<'li'> & { as?: 'li' | 'div'; exitless?: boolean }) {
  const present = useIsPresent()
  const Tag = (as === 'div' ? m.div : m.li) as typeof m.li
  return (
    <Tag
      variants={collapse}
      initial="hidden"
      animate="shown"
      exit={exitless ? undefined : 'gone'}
      inert={!present}
      {...props}
    />
  )
}

/** Item que só aparece e some em opacidade: listas longas, onde animar altura custaria caro. */
export function FadeItem(props: HTMLMotionProps<'li'>) {
  const present = useIsPresent()
  return <m.li variants={fade} {...presence} inert={!present} {...props} />
}

/** Linha de tabela: só opacidade (altura de `<tr>` não anima bem). */
export function AnimatedRow(props: HTMLMotionProps<'tr'>) {
  const present = useIsPresent()
  return <m.tr variants={fade} {...presence} inert={!present} {...props} />
}

type ChipTag = 'li' | 'span' | 'button'

/** Chip/pílula/card: escala + opacidade; os vizinhos deslizam para o lugar (`layout`). */
export function AnimatedChip<T extends ChipTag = 'li'>({
  as,
  ...props
}: HTMLMotionProps<T> & { as?: T }) {
  const present = useIsPresent()
  const Tag = m[as ?? 'li'] as ElementType
  return <Tag layout variants={pop} {...presence} inert={!present} {...props} />
}
