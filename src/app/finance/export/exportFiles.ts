import { toCsv, type ExportDoc, type ExportSection } from '../../../lib/finance/export'

export type ExportFormat = 'pdf' | 'xlsx' | 'csv'

/** Dispara o download de um arquivo já gerado no navegador. */
function save(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** "aaaa-mm-dd" -> Date ao meio-dia UTC: o Excel mostra o mesmo dia em qualquer fuso. */
function excelDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12))
}

const HEAD = { fontWeight: 'bold' as const, backgroundColor: '#EEF1F6' }

type XlsxCell = Record<string, unknown> | null

function sectionRows(section: ExportSection): XlsxCell[][] {
  const cell = (
    value: string | number | null | undefined,
    kind: string,
    bold = false,
  ): XlsxCell => {
    const style = bold ? { fontWeight: 'bold' as const } : {}
    if (value == null || value === '') return null
    if (kind === 'money' && typeof value === 'number') {
      return { value, type: Number, format: '#,##0.00', align: 'right', ...style }
    }
    if (kind === 'date' && /^\d{4}-\d{2}-\d{2}/.test(String(value))) {
      return { value: excelDate(String(value)), type: Date, format: 'dd/mm/yyyy', ...style }
    }
    return { value: String(value), type: String, ...style }
  }
  const rows: XlsxCell[][] = []
  if (section.heading) rows.push([{ value: section.heading, type: String, fontWeight: 'bold' }])
  rows.push(
    section.columns.map((column) => ({
      value: column.label,
      type: String,
      ...HEAD,
      ...(column.kind === 'money' ? { align: 'right' } : {}),
    })),
  )
  for (const row of section.rows) {
    rows.push(section.columns.map((column) => cell(row[column.key], column.kind)))
  }
  if (section.totals) {
    const totals = section.totals
    rows.push(
      section.columns.map((column, index) =>
        cell(totals[column.key], index === 0 ? 'text' : column.kind, true),
      ),
    )
  }
  return rows
}

/**
 * Excel de verdade: números como número e datas como data (dá para somar e filtrar), cabeçalho
 * do relatório no topo, linha de total e colunas na largura do conteúdo.
 */
async function xlsxBlob(doc: ExportDoc): Promise<Blob> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const rows: XlsxCell[][] = [
    [{ value: doc.title, type: String, fontWeight: 'bold', fontSize: 14 }],
    ...doc.meta.map((line) => [{ value: line, type: String }]),
    [],
    ...doc.summary.map((item) => [
      { value: item.label, type: String, fontWeight: 'bold' },
      { value: item.value, type: Number, format: '#,##0.00', fontWeight: 'bold' },
    ]),
  ]
  for (const section of doc.sections) {
    rows.push([], ...sectionRows(section))
  }
  const widest = doc.sections.reduce<number[]>((widths, section) => {
    section.columns.forEach((column, index) => {
      widths[index] = Math.max(widths[index] ?? 0, column.width + 2)
    })
    return widths
  }, [])
  // The library's own cell types are stricter than this neutral builder needs to know about.
  return writeXlsxFile(rows as never, {
    sheet: doc.title.slice(0, 31).replace(/[\\/?*[\]:]/g, ' '),
    columns: widest.map((width) => ({ width })),
  }).toBlob()
}

/** Gera o arquivo no navegador e baixa. PDF e Excel só carregam suas bibliotecas aqui. */
export async function exportDoc(doc: ExportDoc, format: ExportFormat): Promise<void> {
  if (format === 'csv') {
    // BOM: sem ele o Excel abre os acentos trocados.
    const blob = new Blob(['﻿', toCsv(doc)], { type: 'text/csv;charset=utf-8' })
    return save(blob, `${doc.fileName}.csv`)
  }
  if (format === 'xlsx') return save(await xlsxBlob(doc), `${doc.fileName}.xlsx`)
  const { financePdfBlob } = await import('./financePdf')
  save(await financePdfBlob(doc), `${doc.fileName}.pdf`)
}
