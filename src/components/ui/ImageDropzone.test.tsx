import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ImageDropzone } from './ImageDropzone'

function fileInput(container: HTMLElement): HTMLInputElement {
  const input = container.querySelector('input[type="file"]')
  if (!(input instanceof HTMLInputElement)) throw new Error('input de arquivo não encontrado')
  return input
}

afterEach(cleanup)

describe('ImageDropzone', () => {
  it('entrega a imagem válida e mostra o botão de seleção', async () => {
    const onFile = vi.fn()
    const { container } = render(<ImageDropzone label="Logo" onFile={onFile} />)
    expect(screen.getByRole('button', { name: /selecionar imagem/i })).toBeInTheDocument()
    const png = new File(['x'], 'logo.png', { type: 'image/png' })
    await userEvent.upload(fileInput(container), png)
    await waitFor(() => expect(onFile).toHaveBeenCalledWith(png))
  })

  it('recusa arquivo grande demais com mensagem em pt-BR', async () => {
    const onFile = vi.fn()
    const { container } = render(<ImageDropzone label="Logo" maxSizeMb={1} onFile={onFile} />)
    const big = new File([new Uint8Array(2 * 1024 * 1024)], 'grande.png', { type: 'image/png' })
    await userEvent.upload(fileInput(container), big)
    expect(await screen.findByRole('alert')).toHaveTextContent('Arquivo maior que 1 MB.')
    expect(onFile).not.toHaveBeenCalled()
  })

  it('recusa formato que não é imagem', async () => {
    const onFile = vi.fn()
    const { container } = render(<ImageDropzone label="Logo" onFile={onFile} />)
    const pdf = new File(['x'], 'doc.pdf', { type: 'application/pdf' })
    await userEvent.setup({ applyAccept: false }).upload(fileInput(container), pdf)
    expect(await screen.findByRole('alert')).toHaveTextContent('Formato não suportado')
    expect(onFile).not.toHaveBeenCalled()
  })

  it('desabilitado mostra a explicação e bloqueia a seleção', () => {
    render(
      <ImageDropzone
        label="Foto"
        disabled
        disabledHint="Salve antes de enviar."
        onFile={vi.fn()}
      />,
    )
    expect(screen.getByText('Salve antes de enviar.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /selecionar imagem/i })).toBeDisabled()
  })
})
