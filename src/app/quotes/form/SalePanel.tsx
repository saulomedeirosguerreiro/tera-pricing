import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Badge } from '../../../components/ui/Badge'
import { Card, CardHeader } from '../../../components/ui/Card'
import { financeKeys } from '../../../lib/api/finance'
import { listQuotePaymentStatus, listSales } from '../../../lib/api/sales'
import { PAYMENT_SITUATION_LABEL, PAYMENT_SITUATION_TONE } from '../../../lib/finance/entries'
import { SaleLedger } from '../../sales/SaleLedger'
import { SaleBadge } from '../../sales/SalesPage'

type SalePanelProps = { orgId: string; quoteId: string; manager: boolean }

/**
 * Venda e recebimentos do pedido. Proprietário/admin veem o extrato (total, recebido, parcelas,
 * custos) e operam por aqui; os demais veem só a situação do pagamento, sem valores de caixa.
 * A venda nasce no banco quando o pedido é aceito.
 */
export function SalePanel({ orgId, quoteId, manager }: SalePanelProps) {
  const salesQuery = useQuery({
    queryKey: financeKeys.sales(orgId),
    queryFn: () => listSales(orgId),
    enabled: manager,
  })
  const statusQuery = useQuery({
    queryKey: financeKeys.paymentStatus(orgId),
    queryFn: listQuotePaymentStatus,
    enabled: !manager,
  })

  if (!manager) {
    const situation = statusQuery.data?.get(quoteId)
    if (!situation) return null
    return (
      <Card className="flex items-center justify-between gap-3 p-4 sm:px-[22px]">
        <span className="text-sm font-semibold text-ink">Pagamento do cliente</span>
        <Badge tone={PAYMENT_SITUATION_TONE[situation]}>{PAYMENT_SITUATION_LABEL[situation]}</Badge>
      </Card>
    )
  }

  const sale = salesQuery.data?.find((s) => s.quote_id === quoteId)
  return (
    <Card aria-label="Venda e recebimentos" className="p-4 sm:p-[22px]">
      <CardHeader
        title="Venda e recebimentos"
        subtitle={sale ? undefined : 'Visível só para proprietário e admin'}
        action={
          sale ? (
            <span className="flex items-center gap-2">
              <SaleBadge sale={sale} />
              <Link
                to={`/sales?id=${sale.id}`}
                className="text-[13px] font-semibold text-link hover:underline"
              >
                Abrir
              </Link>
            </span>
          ) : null
        }
      />
      {sale ? (
        <SaleLedger sale={sale} />
      ) : (
        <p className="text-[13px] text-muted">
          A venda é criada quando o pedido for aceito. A partir daí você define como o cliente vai
          pagar e registra cada recebimento.
        </p>
      )}
    </Card>
  )
}
