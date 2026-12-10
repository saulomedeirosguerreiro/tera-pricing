import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/Button'
import { Icon, type IconName } from '../../components/icons'
import { Avatar } from '../../components/ui/Avatar'
import { Sheet } from '../../components/ui/Sheet'
import { publicAssetUrl } from '../../lib/api/organizations'
import type { Customer } from '../../lib/api/customers'
import { emailOf, phoneDigits, telUrl, whatsappUrl } from './contact'
import { CustomerForm } from './CustomerForm'
import { CustomerHistory } from './CustomerHistory'
import type { CustomerDetailProps } from './customerDetailTypes'
import { summaryLine } from './customerStats'
import { linkButtonPrimaryLg } from './styles'

const ACTION_CLASS =
  'flex min-h-16 flex-1 flex-col items-center justify-center gap-1 rounded-xl bg-ice text-[13px] font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark'

function ContactActions({ contact }: { contact: string | null }) {
  const digits = phoneDigits(contact)
  const email = emailOf(contact)
  const actions: { href: string; label: string; icon: IconName; external?: boolean }[] = []
  if (digits) {
    actions.push({ href: telUrl(digits), label: 'Ligar', icon: 'phone' })
    actions.push({ href: whatsappUrl(digits), label: 'WhatsApp', icon: 'message', external: true })
  }
  if (email) actions.push({ href: `mailto:${email}`, label: 'E-mail', icon: 'mail' })
  if (actions.length === 0) return null
  return (
    <div className="flex gap-3">
      {actions.map((action) => (
        <a
          key={action.label}
          href={action.href}
          className={ACTION_CLASS}
          {...(action.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        >
          <Icon name={action.icon} size={20} />
          {action.label}
        </a>
      ))}
    </div>
  )
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 border-t border-divider text-[15px] first:border-t-0">
      <span className="text-muted">{label}</span>
      <span className="text-right font-semibold">{value}</span>
    </div>
  )
}

type CustomerSheetProps = CustomerDetailProps & { customer?: Customer }

/** Bottom sheet do mobile: resumo + rodapé fixo; "Editar" troca o conteúdo pelo formulário. */
export function CustomerSheet(props: CustomerSheetProps) {
  const { customer, onClose } = props
  const [editing, setEditing] = useState(!customer)
  const showForm = editing || !customer

  const footer =
    customer && !showForm ? (
      <div className="flex gap-2">
        <Button
          variant="secondary"
          size="lg"
          className="flex-1 text-base"
          onClick={() => setEditing(true)}
        >
          Editar
        </Button>
        <Link
          to={`/quotes/new?customer=${customer.id}`}
          className={`${linkButtonPrimaryLg} flex-[1.4]`}
        >
          Novo orçamento
        </Link>
      </div>
    ) : undefined

  return (
    <Sheet open onClose={onClose} title={customer ? customer.name : 'Novo cliente'} footer={footer}>
      {showForm ? (
        <CustomerForm
          orgId={props.orgId}
          customer={customer}
          onCreated={props.onCreated}
          onChanged={props.onChanged}
          onSaved={() => setEditing(false)}
          onDelete={customer ? () => props.onDelete(customer) : undefined}
          onCancel={customer ? () => setEditing(false) : onClose}
        />
      ) : customer ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Avatar
              name={customer.name}
              src={customer.image_path ? publicAssetUrl(customer.image_path) : null}
              fit="contain"
              size={56}
              shape="rounded"
              className="font-display"
            />
            <p className="min-w-0 flex-1 text-[13px] text-muted">
              {summaryLine(customer, props.quotes.length, props.acceptedSum)}
            </p>
          </div>
          <ContactActions contact={customer.contact} />
          {customer.contact ? <DetailRow label="Contato" value={customer.contact} /> : null}
          <div>
            <h3 className="mb-1 text-[15px] font-semibold">Histórico de orçamentos</h3>
            <CustomerHistory quotes={props.quotes} totalOf={props.totalOf} />
          </div>
        </div>
      ) : null}
    </Sheet>
  )
}
