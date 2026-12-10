import { Link } from 'react-router'
import { Card, CardHeader } from '../../components/ui/Card'
import { Avatar } from '../../components/ui/Avatar'
import { publicAssetUrl } from '../../lib/api/organizations'
import { CustomerForm } from './CustomerForm'
import { CustomerHistory } from './CustomerHistory'
import type { CustomerDetailProps } from './customerDetailTypes'
import { summaryLine } from './customerStats'
import { linkButtonSecondary } from './styles'

/** Painel de detalhe do desktop: cabeçalho, formulário e histórico de orçamentos. */
export function CustomerDetail({
  orgId,
  customer,
  quotes,
  totalOf,
  acceptedSum,
  onCreated,
  onChanged,
  onDelete,
  onClose,
}: CustomerDetailProps) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card className="p-[22px]" aria-label="Detalhe do cliente">
        {customer ? (
          <div className="mb-5 flex flex-wrap items-center gap-4">
            <Avatar
              name={customer.name}
              src={customer.image_path ? publicAssetUrl(customer.image_path) : null}
              fit="contain"
              size={64}
              shape="rounded"
              className="font-display"
            />
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-display text-[22px] font-bold text-ink">
                {customer.name}
              </h2>
              <p className="mt-1 text-[13px] text-muted">
                {summaryLine(customer, quotes.length, acceptedSum)}
              </p>
            </div>
            <Link to={`/quotes/new?customer=${customer.id}`} className={linkButtonSecondary}>
              Novo orçamento
            </Link>
          </div>
        ) : (
          <CardHeader title="Novo cliente" subtitle="Empresa ou revendedor para quem você orça" />
        )}
        <CustomerForm
          key={customer?.id ?? 'new'}
          orgId={orgId}
          customer={customer}
          onCreated={onCreated}
          onChanged={onChanged}
          onDelete={customer ? () => onDelete(customer) : undefined}
          onCancel={customer ? undefined : onClose}
        />
      </Card>

      {customer ? (
        <Card className="p-[22px]">
          <CardHeader title="Histórico de orçamentos" as="h3" />
          <CustomerHistory quotes={quotes} totalOf={totalOf} />
        </Card>
      ) : null}
    </div>
  )
}
