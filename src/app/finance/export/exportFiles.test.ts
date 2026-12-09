import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { transactionsExport, type ExportDoc } from '../../../lib/finance/export'
import { exportDoc } from './exportFiles'

const doc: ExportDoc = transactionsExport(
  [
    {
      direction: 'in',
      amount: 1680.5,
      occurred_on: '2026-12-02',
      description: 'Venda Sagrada Família',
      counterparty_name: 'IDACE',
      account_id: 'a1',
      category_id: 'c1',
      payment_method: 'pix',
      document_number: null,
      entry_id: null,
      transfer_id: null,
    },
  ],
  {
    accounts: [{ id: 'a1', name: 'Caixa Principal' }],
    categories: [{ id: 'c1', name: 'Vendas' }],
    methodLabel: () => 'Pix',
  },
  { company: 'Tera 3D', range: null, filters: [], today: '2026-12-09' },
  false,
)

let saved: { blob: Blob; name: string } | null = null

beforeEach(() => {
  saved = null
  let last: Blob | null = null
  URL.createObjectURL = vi.fn((blob: Blob) => {
    last = blob
    return 'blob:test'
  })
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved = { blob: last!, name: this.download }
  })
})
afterEach(() => vi.restoreAllMocks())

async function bytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer())
}

describe('exportDoc', () => {
  it('CSV: BOM para os acentos, nome do arquivo e a tabela', async () => {
    await exportDoc(doc, 'csv')
    expect(saved!.name).toBe('movimentacoes-tudo.csv')
    const raw = await bytes(saved!.blob)
    expect(Array.from(raw.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
    const text = new TextDecoder().decode(raw)
    expect(text).toContain('Venda Sagrada Família;IDACE;Caixa Principal;Vendas;Pix')
    expect(text).toContain('1680,50')
  })

  it('Excel: gera um .xlsx de verdade (zip)', async () => {
    await exportDoc(doc, 'xlsx')
    expect(saved!.name).toBe('movimentacoes-tudo.xlsx')
    const raw = await bytes(saved!.blob)
    expect(raw.length).toBeGreaterThan(1000)
    expect(String.fromCharCode(raw[0], raw[1])).toBe('PK')
  })

  it('PDF: gera um arquivo PDF', async () => {
    await exportDoc(doc, 'pdf')
    expect(saved!.name).toBe('movimentacoes-tudo.pdf')
    const raw = await bytes(saved!.blob)
    expect(new TextDecoder().decode(raw.slice(0, 5))).toBe('%PDF-')
  }, 20_000)
})
