import { useState } from 'react'
import { Button } from '../../components/Button'
import { Icon, type IconName } from '../../components/icons'
import { Avatar } from '../../components/ui/Avatar'
import { Card, CardHeader } from '../../components/ui/Card'
import { Sheet } from '../../components/ui/Sheet'
import type { OrgMember } from '../../lib/api/members'
import { publicAssetUrl } from '../../lib/api/organizations'
import type { Quote } from '../../lib/api/quotes'
import type { Seller } from '../../lib/api/sellers'
import { formatDocument, formatPhone } from '../../lib/br'
import { displayNameFromEmail } from '../../components/layout/nav'
import { emailOf, phoneDigits, whatsappUrl } from '../customers/contact'
import { CustomerHistory } from '../customers/CustomerHistory'
import { SellerForm } from './SellerForm'
import { sellerSummary } from './sellerStats'

export type SellerPanelProps = {
  orgId: string
  seller?: Seller
  members: OrgMember[]
  takenUserIds: Set<string>
  defaultCommissionRate: number
  quotes: Quote[]
  totalOf: (quote: Quote) => number
  onCreated: (seller: Seller) => void | Promise<void>
  onChanged: () => void | Promise<void>
  onDelete: (seller: Seller) => void
  onClose: () => void
}

const ACTION_CLASS =
  'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl bg-ice px-3 text-[13px] font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark lg:min-h-11 lg:flex-row lg:gap-2'

/** Foto do vendedor (ou iniciais). Com foto, vira um botão que abre a foto grande. */
function SellerPhoto({ seller, size }: { seller: Seller; size: number }) {
  const [open, setOpen] = useState(false)
  const url = seller.image_path ? publicAssetUrl(seller.image_path) : null
  const avatar = (
    <Avatar name={seller.name} src={url} size={size} shape="rounded" className="font-display" />
  )
  if (!url) return avatar
  return (
    <>
      <button
        type="button"
        aria-label={`Ver foto de ${seller.name}`}
        onClick={() => setOpen(true)}
        className="shrink-0 cursor-zoom-in rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
      >
        {avatar}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} placement="center" fit title={seller.name}>
        <img
          src={url}
          alt={`Foto de ${seller.name}`}
          className="mx-auto aspect-square w-full max-w-[512px] rounded-2xl bg-subtle object-contain"
        />
      </Sheet>
    </>
  )
}

/** WhatsApp, e-mail e copiar Pix. */
function SellerActions({ seller }: { seller: Seller }) {
  const [copied, setCopied] = useState(false)
  const digits = phoneDigits(seller.phone)
  const email = emailOf(seller.email)
  const links: { href: string; label: string; icon: IconName; external?: boolean }[] = []
  if (digits)
    links.push({ href: whatsappUrl(digits), label: 'WhatsApp', icon: 'message', external: true })
  if (email) links.push({ href: `mailto:${email}`, label: 'E-mail', icon: 'mail' })
  if (links.length === 0 && !seller.pix_key) return null
  return (
    <div className="flex gap-3">
      {links.map((link) => (
        <a
          key={link.label}
          href={link.href}
          className={ACTION_CLASS}
          {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        >
          <Icon name={link.icon} size={18} />
          {link.label}
        </a>
      ))}
      {seller.pix_key ? (
        <button
          type="button"
          className={ACTION_CLASS}
          onClick={() => {
            void navigator.clipboard?.writeText(seller.pix_key ?? '').then(() => setCopied(true))
          }}
        >
          <Icon name={copied ? 'check' : 'copy'} size={18} />
          {copied ? 'Pix copiado' : 'Copiar Pix'}
        </button>
      ) : null}
    </div>
  )
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 border-t border-divider text-sm first:border-t-0">
      <span className="text-muted">{label}</span>
      <span className="text-right font-semibold break-all">{value}</span>
    </div>
  )
}

function SellerFacts({ seller, members }: { seller: Seller; members: OrgMember[] }) {
  const member = members.find((m) => m.userId === seller.user_id)
  const rows = [
    seller.phone ? ['WhatsApp / telefone', formatPhone(seller.phone)] : null,
    seller.email ? ['E-mail', seller.email] : null,
    seller.document ? ['CPF / CNPJ', formatDocument(seller.document)] : null,
    seller.pix_key ? ['Chave Pix', seller.pix_key] : null,
    member ? ['Membro da equipe', displayNameFromEmail(member.email)] : null,
  ].filter((row): row is [string, string] => row != null)
  if (rows.length === 0) return null
  return (
    <div>
      {rows.map(([label, value]) => (
        <DetailRow key={label} label={label} value={value} />
      ))}
    </div>
  )
}

function useSummary(props: SellerPanelProps) {
  return sellerSummary(props.quotes)
}

/** Painel do desktop: cabeçalho com resumo, formulário e documentos do vendedor. */
export function SellerDetail(props: SellerPanelProps) {
  const { seller } = props
  const summary = useSummary(props)
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card className="p-[22px]" aria-label="Detalhe do vendedor">
        {seller ? (
          <div className="mb-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <SellerPhoto seller={seller} size={64} />
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-display text-[22px] font-bold text-ink">
                  {seller.name}
                </h2>
                <p className="mt-1 text-[13px] text-muted">{summary}</p>
              </div>
            </div>
            <SellerActions seller={seller} />
          </div>
        ) : (
          <CardHeader title="Novo vendedor" subtitle="Quem fecha as vendas e recebe comissão" />
        )}
        <SellerForm
          key={seller?.id ?? 'new'}
          orgId={props.orgId}
          seller={seller}
          members={props.members}
          takenUserIds={props.takenUserIds}
          defaultCommissionRate={props.defaultCommissionRate}
          onCreated={props.onCreated}
          onChanged={props.onChanged}
          onDelete={seller ? () => props.onDelete(seller) : undefined}
          onCancel={seller ? undefined : props.onClose}
        />
      </Card>

      {seller ? (
        <Card className="p-[22px]">
          <CardHeader title="Orçamentos e pedidos" as="h3" />
          <CustomerHistory
            quotes={props.quotes}
            totalOf={props.totalOf}
            emptyText="Nenhum orçamento com este vendedor ainda."
          />
        </Card>
      ) : null}
    </div>
  )
}

/** Bottom sheet do celular: resumo + dados; "Editar" troca pelo formulário. */
export function SellerSheet(props: SellerPanelProps) {
  const { seller, onClose } = props
  const [editing, setEditing] = useState(!seller)
  const summary = useSummary(props)
  const showForm = editing || !seller

  const footer =
    seller && !showForm ? (
      <Button
        variant="secondary"
        size="lg"
        className="w-full text-base"
        onClick={() => setEditing(true)}
      >
        Editar
      </Button>
    ) : undefined

  return (
    <Sheet open onClose={onClose} title={seller ? seller.name : 'Novo vendedor'} footer={footer}>
      {showForm ? (
        <SellerForm
          orgId={props.orgId}
          seller={seller}
          members={props.members}
          takenUserIds={props.takenUserIds}
          defaultCommissionRate={props.defaultCommissionRate}
          onCreated={props.onCreated}
          onChanged={props.onChanged}
          onSaved={() => setEditing(false)}
          onDelete={seller ? () => props.onDelete(seller) : undefined}
          onCancel={seller ? () => setEditing(false) : onClose}
        />
      ) : seller ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <SellerPhoto seller={seller} size={56} />
            <p className="min-w-0 flex-1 text-[13px] text-muted">{summary}</p>
          </div>
          <SellerActions seller={seller} />
          <SellerFacts seller={seller} members={props.members} />
          <div>
            <h3 className="mb-1 text-[15px] font-semibold">Orçamentos e pedidos</h3>
            <CustomerHistory
              quotes={props.quotes}
              totalOf={props.totalOf}
              emptyText="Nenhum orçamento com este vendedor ainda."
            />
          </div>
        </div>
      ) : null}
    </Sheet>
  )
}
