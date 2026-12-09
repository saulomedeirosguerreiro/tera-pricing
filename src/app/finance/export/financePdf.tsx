import { pdf } from '@react-pdf/renderer'
import type { ExportDoc } from '../../../lib/finance/export'
import { FinanceReport } from './FinanceReport'

/** Gera o PDF no navegador. Carregado sob demanda: só quem exporta baixa o gerador. */
export function financePdfBlob(doc: ExportDoc): Promise<Blob> {
  return pdf(<FinanceReport doc={doc} />).toBlob()
}
