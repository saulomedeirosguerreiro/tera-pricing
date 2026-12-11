import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { domMax, LazyMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { AnimatedChip, AnimatedItem, AnimatedList } from './AnimatedList'

function List({ items, resetKey }: { items: string[]; resetKey?: string }) {
  return (
    <ul>
      <AnimatedList resetKey={resetKey}>
        {items.map((item) => (
          <AnimatedItem key={item}>{item}</AnimatedItem>
        ))}
      </AnimatedList>
    </ul>
  )
}

// Com o motor carregado (como no app), ao contrário dos demais testes, que rodam sem animação.
function withMotion(node: ReactNode) {
  return <LazyMotion features={domMax}>{node}</LazyMotion>
}

afterEach(() => cleanup())

describe('AnimatedList', () => {
  it('sem o motor de animação, remove o item na hora', () => {
    const { rerender } = render(<List items={['a', 'b']} />)
    rerender(<List items={['a']} />)
    expect(screen.queryByText('b')).toBeNull()
  })

  it('com o motor, o item sai animando, fica inerte e depois é removido', async () => {
    const { rerender } = render(withMotion(<List items={['a', 'b']} />))
    rerender(withMotion(<List items={['a']} />))
    expect(screen.getByText('b')).toHaveAttribute('inert')
    await waitFor(() => expect(screen.queryByText('b')).toBeNull())
    expect(screen.getByText('a')).not.toHaveAttribute('inert')
  })

  it('o item novo entra e termina visível', async () => {
    const { rerender } = render(withMotion(<List items={['a']} />))
    rerender(withMotion(<List items={['a', 'b']} />))
    await waitFor(() => expect(screen.getByText('b')).toHaveStyle({ opacity: '1' }))
  })

  it('trocar o resetKey troca a lista de uma vez, sem saída animada', () => {
    const { rerender } = render(withMotion(<List items={['a', 'b']} resetKey="x" />))
    rerender(withMotion(<List items={['c']} resetKey="y" />))
    expect(screen.queryByText('a')).toBeNull()
    expect(screen.getByText('c')).toHaveStyle({ opacity: '1' })
  })

  it('chips saem no modo popLayout', async () => {
    const chips = (items: string[]) =>
      withMotion(
        <div>
          <AnimatedList mode="popLayout">
            {items.map((item) => (
              <AnimatedChip as="button" key={item}>
                {item}
              </AnimatedChip>
            ))}
          </AnimatedList>
        </div>,
      )
    const { rerender } = render(chips(['a', 'b']))
    rerender(chips(['b']))
    await waitFor(() => expect(screen.queryByText('a')).toBeNull())
    expect(screen.getByRole('button', { name: 'b' })).toBeInTheDocument()
  })
})
