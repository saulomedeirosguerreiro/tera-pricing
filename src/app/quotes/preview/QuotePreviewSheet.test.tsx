import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { QuoteDocumentData } from '../QuoteDocument'
import { QuotePreviewSheet } from './QuotePreviewSheet'

const blob = new Blob(['%PDF'], { type: 'application/pdf' })
const quotePdfBlob = vi.fn<() => Promise<Blob>>()
const renderPdfPages = vi.fn()

vi.mock('../quotePdf', () => ({ quotePdfBlob: () => quotePdfBlob() }))
vi.mock('./renderPdfPages', () => ({
  targetPixelWidth: () => 1000,
  renderPdfPages: (...args: unknown[]) => renderPdfPages(...args) as unknown,
}))

const data = {} as QuoteDocumentData
const pages = [
  { src: 'data:image/png;base64,AAA', width: 595, height: 842 },
  { src: 'data:image/png;base64,BBB', width: 595, height: 842 },
]

function setup(unsaved = false) {
  const onDownload = vi.fn(() => Promise.resolve())
  const onClose = vi.fn()
  render(
    <QuotePreviewSheet
      title="Pré-visualização — Orçamento Nº 2026-001"
      data={data}
      unsaved={unsaved}
      onDownload={onDownload}
      onClose={onClose}
    />,
  )
  return { onDownload, onClose }
}

afterEach(cleanup)

describe('QuotePreviewSheet', () => {
  beforeEach(() => {
    quotePdfBlob.mockReset().mockResolvedValue(blob)
    renderPdfPages.mockReset().mockResolvedValue(pages)
  })

  it('mostra o carregando e depois todas as páginas do PDF', async () => {
    const { onDownload } = setup()
    expect(screen.getByText('Gerando pré-visualização…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /baixar pdf/i })).toBeDisabled()
    expect(await screen.findByAltText('Página 1 de 2')).toBeInTheDocument()
    expect(screen.getByAltText('Página 2 de 2')).toBeInTheDocument()
    expect(renderPdfPages).toHaveBeenCalledWith(blob, 1000)

    await userEvent.click(screen.getByRole('button', { name: 'Baixar PDF' }))
    expect(onDownload).toHaveBeenCalledWith(blob)
  })

  it('falhou: mostra o erro e tenta de novo', async () => {
    renderPdfPages.mockRejectedValueOnce(new Error('boom'))
    setup()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível gerar a pré-visualização.',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByAltText('Página 1 de 2')).toBeInTheDocument()
    expect(quotePdfBlob).toHaveBeenCalledTimes(2)
  })

  it('com alterações não salvas avisa e salva antes de baixar', async () => {
    const { onDownload } = setup(true)
    expect(screen.getByText('Inclui alterações ainda não salvas.')).toBeInTheDocument()
    await screen.findByAltText('Página 1 de 2')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar e baixar PDF' }))
    expect(onDownload).toHaveBeenCalledWith(blob)
  })

  it('Fechar fecha', async () => {
    const { onClose } = setup()
    await screen.findByAltText('Página 1 de 2')
    await userEvent.click(screen.getAllByRole('button', { name: 'Fechar' })[0])
    expect(onClose).toHaveBeenCalled()
  })
})
