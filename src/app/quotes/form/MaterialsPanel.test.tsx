import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MaterialsPanel } from './MaterialsPanel'

afterEach(cleanup)

describe('MaterialsPanel', () => {
  it('uma linha por cor com gramas e rolos, total e aviso de itens de fora', () => {
    render(
      <MaterialsPanel
        summary={{
          colors: [
            { color: '#FFFFFF', grams: 1250.6, rolls: 2 },
            { color: '#000000', grams: 200, rolls: 1 },
          ],
          totalGrams: 1450.6,
          totalRolls: 3,
          missingItems: 1,
        }}
      />,
    )
    expect(screen.getByText('Uso interno · não aparece para o cliente')).toBeInTheDocument()
    const rows = screen.getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('#FFFFFF1.251 g2 rolos')
    expect(rows[1]).toHaveTextContent('#000000200 g1 rolo')
    expect(screen.getByText('1.451 g · 3 rolos')).toBeInTheDocument()
    expect(screen.getByText(/1 item sem dados de filamento/)).toBeInTheDocument()
  })

  it('sem filamento cadastrado: explica', () => {
    render(
      <MaterialsPanel summary={{ colors: [], totalGrams: 0, totalRolls: 0, missingItems: 2 }} />,
    )
    expect(screen.getByText(/Nenhum item tem filamento/)).toBeInTheDocument()
    expect(screen.getByText(/2 itens sem dados de filamento/)).toBeInTheDocument()
  })

  it('texto vazio próprio, slot de controles e aviso de itens de fora desligável', () => {
    render(
      <MaterialsPanel
        summary={{ colors: [], totalGrams: 0, totalRolls: 0, missingItems: 1 }}
        emptyText="Preencha as gramas."
        showMissing={false}
      >
        <span>controle</span>
      </MaterialsPanel>,
    )
    expect(screen.getByText('Preencha as gramas.')).toBeInTheDocument()
    expect(screen.getByText('controle')).toBeInTheDocument()
    expect(screen.queryByText(/sem dados de filamento/)).not.toBeInTheDocument()
  })
})
