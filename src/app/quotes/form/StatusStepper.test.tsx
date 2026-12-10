import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StatusStepper } from './StatusStepper'

afterEach(cleanup)

const props = { isOrder: false, busy: false, onChange: () => {} }

describe('StatusStepper', () => {
  it('a etapa atual não é clicável; as outras dizem a ação que fazem', () => {
    render(<StatusStepper {...props} status="sent" />)
    expect(screen.getByRole('button', { name: 'Etapa atual: Enviado' })).toBeDisabled()
    // Para trás é "voltar", para frente é "marcar como".
    expect(screen.getByRole('button', { name: 'Voltar para Rascunho' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Marcar como Aceito' })).toBeEnabled()
  })

  it('clicar numa etapa manda o status dela', () => {
    const onChange = vi.fn()
    render(<StatusStepper {...props} status="draft" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como Aceito' }))
    expect(onChange).toHaveBeenCalledWith('accepted')
  })

  it('salvando: tudo desabilitado e a etapa clicada marcada como ocupada', () => {
    const { rerender } = render(<StatusStepper {...props} status="draft" />)
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como Enviado' }))
    rerender(<StatusStepper {...props} status="draft" busy />)
    const sent = screen.getByRole('button', { name: 'Marcar como Enviado' })
    expect(sent).toBeDisabled()
    expect(sent).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('button', { name: 'Marcar como Aceito' })).not.toHaveAttribute(
      'aria-busy',
    )
  })

  it('desfecho: o fluxo continua clicável para voltar atrás', () => {
    render(<StatusStepper {...props} status="rejected" />)
    expect(screen.getByRole('status')).toHaveTextContent('O cliente recusou este documento.')
    for (const name of ['Marcar como Rascunho', 'Marcar como Enviado', 'Marcar como Aceito'])
      expect(screen.getByRole('button', { name })).toBeEnabled()
  })

  it('só o pedido pode ser cancelado', () => {
    const quote = render(<StatusStepper {...props} status="sent" />)
    expect(quote.queryByRole('button', { name: 'Cancelar pedido' })).toBeNull()
    cleanup()
    render(<StatusStepper {...props} status="sent" isOrder />)
    expect(screen.getByRole('button', { name: 'Cancelar pedido' })).toBeEnabled()
  })
})
