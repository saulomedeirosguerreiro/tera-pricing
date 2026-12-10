import type { Quote, QuoteHeaderPatch } from '../../../lib/api/quotes'
import type { Seller } from '../../../lib/api/sellers'
import type { QuoteFormInput } from '../../../lib/validation/quotes'

type Customer = { customer_id: string | null; client_name_snapshot: string }

/**
 * O que o "Salvar" grava a partir do formulário — e o que a pré-visualização mostra antes de
 * salvar. Uma regra só, para o PDF pré-visualizado nunca divergir do salvo.
 */
export function quoteHeaderPatch(
  quote: Quote,
  values: QuoteFormInput,
  sellers: Seller[],
  customer: Customer,
): QuoteHeaderPatch {
  const hasDiscount = values.discount_kind != null && values.discount_value != null
  // O nome do vendedor é histórico: só é regravado quando o vendedor muda.
  const sellerChanged = values.seller_id !== quote.seller_id
  return {
    ...values,
    commission_rate: values.seller_id ? values.commission_rate : null,
    ...(sellerChanged
      ? {
          seller_name_snapshot: values.seller_id
            ? (sellers.find((s) => s.id === values.seller_id)?.name ?? null)
            : null,
        }
      : {}),
    discount_kind: hasDiscount ? values.discount_kind : null,
    discount_value: hasDiscount ? values.discount_value : null,
    // O valor só existe no frete cobrado (check do banco).
    freight_value: values.freight_mode === 'charged' ? values.freight_value : null,
    ...customer,
  }
}

/** O orçamento como ficaria salvo com estes valores (para a pré-visualização). */
export function previewQuote(
  quote: Quote,
  values: QuoteFormInput,
  sellers: Seller[],
  customer: Customer,
): Quote {
  return { ...quote, ...quoteHeaderPatch(quote, values, sellers, customer) }
}
