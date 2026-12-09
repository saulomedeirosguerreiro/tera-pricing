import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LeadTimeCalculatorPage from './LeadTimeCalculatorPage'

vi.mock('../../lib/org/OrgProvider', () => ({
  useOrg: () => ({ activeMembership: { organizationId: 'org1' } }),
}))

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 7, 10)) // segunda-feira
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

async function fillOrder(pieces: string, hours: string) {
  await userEvent.type(screen.getByLabelText('Peças'), pieces)
  await userEvent.type(screen.getByLabelText('Tempo por peça'), hours)
}

describe('LeadTimeCalculatorPage', () => {
  it('pede peças e horas antes de calcular', () => {
    render(<LeadTimeCalculatorPage />)
    expect(screen.getByText(/informe as peças e o tempo por peça/i)).toBeInTheDocument()
  })

  it('mostra a faixa e as datas com os parâmetros padrão', async () => {
    render(<LeadTimeCalculatorPage />)
    await fillOrder('100', '2')
    expect(screen.getByText('23 a 28 dias úteis')).toBeInTheDocument()
    expect(screen.getByText('15 dias úteis')).toBeInTheDocument() // impressão
    expect(screen.getByText(/qui, 07\/01\/2027/)).toBeInTheDocument()
  })

  it('aceita vírgula nas horas e recalcula ao mudar um parâmetro', async () => {
    render(<LeadTimeCalculatorPage />)
    await fillOrder('100', '2,0')
    const printers = screen.getByLabelText('Impressoras')
    await userEvent.clear(printers)
    await userEvent.type(printers, '4')
    expect(screen.getByText('12 a 15 dias úteis')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('tera:leadTimeParams:org1') ?? '{}')).toMatchObject({
      printers: 4,
    })
  })

  it.each(['2h', '120m', '2:00', '1h + 60m'])('"%s" dá o mesmo prazo que 2 horas', async (time) => {
    render(<LeadTimeCalculatorPage />)
    await fillOrder('100', time)
    expect(screen.getByText('23 a 28 dias úteis')).toBeInTheDocument()
    expect(screen.getByText('= 2h00 por peça')).toBeInTheDocument()
  })

  it('horas e minutos convertem para o cálculo', async () => {
    render(<LeadTimeCalculatorPage />)
    await fillOrder('100', '1,5')
    const decimal = screen.getByText('Prazo em dias úteis').nextSibling?.textContent
    expect(decimal).toMatch(/\d+ a \d+ dias úteis/)
    for (const time of ['1h30m', '1h30', '1:30', '90m']) {
      const field = screen.getByLabelText('Tempo por peça')
      await userEvent.clear(field)
      await userEvent.type(field, time)
      expect(screen.getByText('= 1h30 por peça')).toBeInTheDocument()
      expect(screen.getByText('Prazo em dias úteis').nextSibling?.textContent).toBe(decimal)
    }
  })

  it('texto que não dá para ler mostra erro e não calcula', async () => {
    render(<LeadTimeCalculatorPage />)
    await fillOrder('100', 'duas horas')
    expect(screen.getByText('Use, por exemplo, 2h30m, 45m ou 2,5.')).toBeInTheDocument()
    expect(screen.queryByText('Prazo em dias úteis')).not.toBeInTheDocument()
  })

  it('restaura os padrões', async () => {
    render(<LeadTimeCalculatorPage />)
    const printers = screen.getByLabelText('Impressoras')
    await userEvent.clear(printers)
    await userEvent.type(printers, '3')
    await userEvent.click(screen.getByRole('button', { name: /restaurar padrões/i }))
    expect(screen.getByLabelText('Impressoras')).toHaveValue('1')
  })

  it('copia o texto para o cliente', async () => {
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    render(<LeadTimeCalculatorPage />)
    await user.type(screen.getByLabelText('Peças'), '100')
    await user.type(screen.getByLabelText('Tempo por peça'), '2')
    await user.click(screen.getByRole('button', { name: /copiar texto para o cliente/i }))
    expect(writeText).toHaveBeenCalledWith(
      'Prazo estimado: 23 a 28 dias úteis (entrega entre qui, 07/01/2027 e qui, 14/01/2027).',
    )
    expect(await screen.findByText('Texto copiado')).toBeInTheDocument()
  })
})
