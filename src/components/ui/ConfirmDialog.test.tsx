import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConfirmProvider, useConfirm, useNotify } from './ConfirmDialog'

function Probe() {
  const confirm = useConfirm()
  const notify = useNotify()
  const [answer, setAnswer] = useState('')
  return (
    <>
      <button
        onClick={() => {
          void (async () => {
            const ok = await confirm({
              title: 'Excluir a conta de Fornecedor X?',
              body: 'Não dá para desfazer.',
              confirmLabel: 'Excluir conta',
              cancelLabel: 'Manter conta',
              danger: true,
            })
            setAnswer(ok ? 'sim' : 'não')
          })()
        }}
      >
        Excluir
      </button>
      <button
        onClick={() => {
          void (async () => {
            await notify({ title: 'O comprovante não pôde ser enviado.' })
            setAnswer('avisado')
          })()
        }}
      >
        Avisar
      </button>
      <output>{answer}</output>
    </>
  )
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('ConfirmDialog', () => {
  it('resolve true quando a pessoa confirma', async () => {
    const user = userEvent.setup()
    render(
      <ConfirmProvider>
        <Probe />
      </ConfirmProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Excluir' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Excluir a conta de Fornecedor X?' })
    expect(dialog).toHaveAccessibleDescription('Não dá para desfazer.')
    await user.click(screen.getByRole('button', { name: 'Excluir conta' }))
    expect(screen.getByRole('status')).toHaveTextContent('sim')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('resolve false quando a pessoa desiste', async () => {
    const user = userEvent.setup()
    render(
      <ConfirmProvider>
        <Probe />
      </ConfirmProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Excluir' }))
    await user.click(screen.getByRole('button', { name: 'Manter conta' }))
    expect(screen.getByRole('status')).toHaveTextContent('não')
  })

  it('mostra um aviso com um botão só', async () => {
    const user = userEvent.setup()
    render(
      <ConfirmProvider>
        <Probe />
      </ConfirmProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Avisar' }))
    expect(
      screen.getByRole('alertdialog', { name: 'O comprovante não pôde ser enviado.' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Entendi' }))
    expect(screen.getByRole('status')).toHaveTextContent('avisado')
  })

  it('sem o provider usa o diálogo do navegador', async () => {
    const user = userEvent.setup()
    const native = vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<Probe />)
    await user.click(screen.getByRole('button', { name: 'Excluir' }))
    expect(native).toHaveBeenCalledWith('Excluir a conta de Fornecedor X?\n\nNão dá para desfazer.')
    expect(await screen.findByText('sim')).toBeInTheDocument()
  })
})
