import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { TooltipRenderProps } from 'react-joyride'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TourTooltip } from './TourTooltip'

function setup(over: Partial<TooltipRenderProps> = {}) {
  const handlers = { back: vi.fn(), close: vi.fn(), primary: vi.fn(), skip: vi.fn() }
  const controls = { skip: vi.fn() } as unknown as TooltipRenderProps['controls']
  const button = (action: string, onClick: () => void) => ({
    'aria-label': action,
    'data-action': action,
    onClick,
    role: 'button',
    title: action,
  })
  const props = {
    continuous: true,
    index: 2,
    size: 9,
    isLastStep: false,
    step: { title: 'Produtos', content: 'Cadastre peças.' },
    controls,
    backProps: button('back', handlers.back),
    closeProps: button('close', handlers.close),
    primaryProps: button('primary', handlers.primary),
    skipProps: button('skip', handlers.skip),
    tooltipProps: { 'aria-modal': true, role: 'alertdialog' },
    ...over,
  } as unknown as TooltipRenderProps
  render(<TourTooltip {...props} />)
  return { handlers, controls }
}

afterEach(cleanup)

describe('TourTooltip', () => {
  it('mostra título, texto e progresso', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Produtos' })).toBeInTheDocument()
    expect(screen.getByText('Cadastre peças.')).toBeInTheDocument()
    expect(screen.getByText('Passo 3 de 9')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3')
  })

  it('avança, volta e encerra', async () => {
    const { handlers } = setup()
    await userEvent.click(screen.getByRole('button', { name: /Próximo/ }))
    await userEvent.click(screen.getByRole('button', { name: /Voltar/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Encerrar o tour' }))
    expect(handlers.primary).toHaveBeenCalledOnce()
    expect(handlers.back).toHaveBeenCalledOnce()
    expect(handlers.close).toHaveBeenCalledOnce()
  })

  it('no primeiro passo oferece pular em vez de voltar', async () => {
    const { handlers } = setup({ index: 0 })
    expect(screen.queryByRole('button', { name: /Voltar/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Pular tour' }))
    expect(handlers.skip).toHaveBeenCalledOnce()
  })

  it('no último passo o botão principal conclui', () => {
    setup({ index: 8, isLastStep: true })
    expect(screen.getByRole('button', { name: /Concluir/ })).toBeInTheDocument()
  })

  it('Esc encerra o tour', () => {
    const { controls } = setup()
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' })
    expect(controls.skip).toHaveBeenCalledWith('button_close')
  })
})
