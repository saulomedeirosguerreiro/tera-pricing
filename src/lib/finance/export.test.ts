import { describe, expect, it } from 'vitest'
import {
  closingExport,
  entriesExport,
  periodLabel,
  salesExport,
  toCsv,
  transactionsExport,
  type ExportContext,
} from './export'

const context: ExportContext = {
  company: 'Tera 3D',
  range: { from: '2026-12-01', to: '2026-12-31' },
  filters: ['Tipo: A pagar'],
  today: '2026-12-09',
}
const lookups = {
  accounts: [{ id: 'a1', name: 'Caixa' }],
  categories: [{ id: 'c1', name: 'Vendas' }],
  methodLabel: (value: string | null) => (value === 'pix' ? 'Pix' : (value ?? '')),
}
const entry = (over: object = {}) => ({
  direction: 'payable',
  counterparty_name: 'Imobiliária',
  description: 'Aluguel',
  amount: 1500,
  paid_amount: 500,
  due_date: '2026-12-10',
  status: 'open',
  settled_on: null,
  category_id: null,
  installment_number: null,
  installment_count: null,
  ...over,
})
const move = (over: object = {}) => ({
  direction: 'in',
  amount: 300,
  occurred_on: '2026-12-02',
  description: 'Venda',
  counterparty_name: null,
  account_id: 'a1',
  category_id: 'c1',
  payment_method: 'pix',
  document_number: null,
  entry_id: null,
  transfer_id: null,
  ...over,
})

describe('contas a pagar e a receber', () => {
  const doc = entriesExport(
    [
      entry(),
      entry({ direction: 'receivable', counterparty_name: 'IDACE', amount: 840, paid_amount: 0 }),
      entry({ status: 'cancelled', amount: 999, paid_amount: 0 }),
    ],
    lookups.categories,
    context,
  )

  it('cabeçalho traz empresa, período e filtros', () => {
    expect(doc.meta).toEqual([
      'Tera 3D',
      'Vencimento: 01/12/2026 a 31/12/2026',
      'Filtros: Tipo: A pagar',
      'Gerado em 09/12/2026',
    ])
    expect(doc.fileName).toBe('contas-a-pagar-e-receber-2026-12-01-a-2026-12-31')
  })

  it('resumo ignora as canceladas; a linha de total soma o que está listado', () => {
    expect(doc.summary).toEqual([
      { label: 'A receber', value: 840 },
      { label: 'A pagar', value: 1000 },
      { label: 'Saldo previsto', value: -160 },
    ])
    expect(doc.sections[0].rows[2]).toMatchObject({ situation: 'Cancelada', open: 0 })
    expect(doc.sections[0].totals).toMatchObject({ amount: 3339, paid: 500, open: 1840 })
  })

  it('situação segue a regra da tela', () => {
    expect(doc.sections[0].rows[0].situation).toBe('Parcial')
    expect(doc.sections[0].rows[1].situation).toBe('Pendente')
  })
})

describe('movimentações', () => {
  const moves = [
    move(),
    move({ direction: 'out', amount: 120, description: 'Filamento; preto', category_id: null }),
    move({ direction: 'out', amount: 200, transfer_id: 't1', description: 'Transferência' }),
  ]

  it('na empresa inteira, transferência aparece na lista mas não nos totais', () => {
    const doc = transactionsExport(moves, lookups, context, false)
    expect(doc.sections[0].rows).toHaveLength(3)
    expect(doc.summary.map((s) => s.value)).toEqual([300, 120, 180])
    expect(doc.meta).toContain('Transferências entre contas não entram nos totais.')
  })

  it('numa conta só, transferência conta', () => {
    const doc = transactionsExport(moves, lookups, context, true)
    expect(doc.summary.map((s) => s.value)).toEqual([300, 320, -20])
  })

  it('CSV: só a tabela, ponto e vírgula, vírgula decimal, data em pt-BR e texto com ; entre aspas', () => {
    const [header, first, second] = toCsv(transactionsExport(moves, lookups, context, false)).split(
      '\r\n',
    )
    expect(header).toBe(
      'Data;Descrição;Cliente / Fornecedor;Conta;Categoria;Forma;Origem;Documento;Entrada;Saída',
    )
    expect(first).toBe('02/12/2026;Venda;;Caixa;Vendas;Pix;Lançamento;;300,00;')
    expect(second).toBe('02/12/2026;"Filamento; preto";;Caixa;;Pix;Lançamento;;;120,00')
  })
})

describe('vendas', () => {
  it('canceladas aparecem, mas ficam fora dos totais', () => {
    const sale = (over: object = {}) => ({
      sold_on: '2026-12-05',
      order_number_snapshot: '2026-007',
      customer_name_snapshot: 'IDACE',
      description: null,
      total_amount: 1680,
      received_amount: 840,
      receivable_open_amount: 840,
      status: 'active',
      ...over,
    })
    const doc = salesExport([sale(), sale({ status: 'cancelled', total_amount: 500 })], context)
    expect(doc.sections[0].rows.map((r) => r.situation)).toEqual(['Parcial', 'Cancelada'])
    expect(doc.summary).toEqual([
      { label: 'Vendido', value: 1680 },
      { label: 'Recebido', value: 840 },
      { label: 'A receber', value: 840 },
    ])
  })
})

describe('fechamento de caixa', () => {
  it('traz o retrato por conta e os lançamentos do dia', () => {
    const doc = closingExport(
      { day: '2026-12-02', total_in: 300, total_out: 120, closed_at: null, notes: 'Troco a menor' },
      [
        {
          account_name: 'Caixa',
          opening_balance: 500,
          total_in: 300,
          total_out: 320,
          expected_balance: 480,
          counted_balance: 470,
          difference: -10,
          note: 'Troco',
        },
      ],
      [move()],
      lookups,
      'Tera 3D',
    )
    expect(doc.title).toBe('Fechamento de caixa — 02/12/2026')
    expect(doc.fileName).toBe('fechamento-de-caixa-2026-12-02')
    expect(doc.meta).toContain('Observações: Troco a menor')
    expect(doc.summary[2]).toEqual({ label: 'Líquido', value: 180 })
    expect(doc.sections.map((s) => s.heading)).toEqual(['Saldo por conta', 'Lançamentos do dia'])
    expect(doc.sections[0].rows[0]).toMatchObject({ expected: 480, counted: 470, difference: -10 })
    expect(doc.sections[1].columns.some((c) => c.key === 'date')).toBe(false)
  })
})

describe('periodLabel', () => {
  it('sem período é tudo', () => {
    expect(periodLabel(null)).toBe('Todo o período')
  })
})
