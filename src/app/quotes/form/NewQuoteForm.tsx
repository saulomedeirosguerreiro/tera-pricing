import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { Card } from '../../../components/ui/Card'
import { PageBody, PageHeader } from '../../../components/ui/PageHeader'
import { Segmented } from '../../../components/ui/Segmented'
import { createCustomer, type Customer } from '../../../lib/api/customers'
import type { Organization } from '../../../lib/api/organizations'
import type { Seller } from '../../../lib/api/sellers'
import { createQuote } from '../../../lib/api/quotes'
import { friendlyError } from '../../../lib/errors'
import { COMMISSION_MAX, COMMISSION_MIN } from '../../../lib/quotes/commission'
import { newCustomerNameSchema } from '../../../lib/validation/quotes'
import { NewQuoteChooser, type NewQuoteMode } from '../NewQuoteChooser'
import { CustomerPicker } from './CustomerPicker'
import { SellerField } from './SellerField'
import { track } from '../../../lib/analytics/ga'

type DocType = 'quote' | 'order'

const DOC_TYPE_OPTIONS: { value: DocType; label: string }[] = [
  { value: 'quote', label: 'Orçamento' },
  { value: 'order', label: 'Pedido' },
]

type NewQuoteFormProps = {
  orgId: string
  customers: Customer[]
  sellers: Seller[]
  org: Organization
  userId: string | null
}

/** Fluxo de criação: tipo + cliente (existente ou novo). `?customer=<id>` pré-seleciona o cliente. */
export function NewQuoteForm({ orgId, customers, sellers, org, userId }: NewQuoteFormProps) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const isQuick = params.get('mode') === 'quick'
  // Sem ?mode=, pergunta antes: orçamento padrão (catálogo) ou rápido (itens digitados).
  const chooserOpen = !params.get('mode')

  function chooseMode(mode: NewQuoteMode) {
    const next = new URLSearchParams(params)
    next.set('mode', mode)
    setParams(next, { replace: true })
  }
  const presetCustomer = customers.find((c) => c.id === params.get('customer'))
  const [docType, setDocType] = useState<DocType>('quote')
  const [customerChoice, setCustomerChoice] = useState(presetCustomer?.id ?? 'new')
  const [newName, setNewName] = useState('')
  const [newContact, setNewContact] = useState('')
  // Vendedor ligado ao usuário logado já vem escolhido (pode trocar ou limpar).
  const ownSeller = userId ? sellers.find((s) => s.user_id === userId) : undefined
  const [seller, setSeller] = useState<{ id: string | null; rate: number | null }>({
    id: ownSeller?.id ?? null,
    rate: ownSeller ? ownSeller.default_commission_rate : null,
  })
  const commissionError =
    seller.id &&
    (seller.rate == null || seller.rate < COMMISSION_MIN || seller.rate > COMMISSION_MAX)
      ? `Informe a comissão (${COMMISSION_MIN}% a ${COMMISSION_MAX}%).`
      : undefined
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function resolveCustomer(): Promise<{ id: string; name: string } | null> {
    if (customerChoice !== 'new') {
      const found = customers.find((c) => c.id === customerChoice)
      if (!found) setError('Selecione um cliente.')
      return found ? { id: found.id, name: found.name } : null
    }
    const parsed = newCustomerNameSchema.safeParse(newName)
    if (!parsed.success) {
      setError(parsed.error.issues[0].message)
      return null
    }
    const created = await createCustomer(orgId, {
      name: parsed.data,
      contact: newContact.trim() || null,
      show_name_with_logo: true,
    })
    return { id: created.id, name: created.name }
  }

  async function handleCreate() {
    setError(null)
    if (commissionError) return
    setSubmitting(true)
    try {
      const customer = await resolveCustomer()
      if (!customer) return
      const created = await createQuote(orgId, {
        customer_id: customer.id,
        client_name_snapshot: customer.name,
        doc_type: docType,
        payment_terms: org.default_payment_terms,
        delivery_terms: org.default_delivery_terms,
        notes: org.default_notes,
        created_by: userId,
        ...(isQuick ? { is_quick: true } : {}),
        ...(seller.id
          ? {
              seller_id: seller.id,
              seller_name_snapshot: sellers.find((s) => s.id === seller.id)?.name ?? null,
              commission_rate: seller.rate,
            }
          : {}),
      })
      track('quote_created', { mode: isQuick ? 'quick' : 'full', doc_type: docType })
      void navigate(`/quotes/${created.id}`, { replace: true })
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível criar o orçamento.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PageBody width="max-w-[640px]">
      <PageHeader
        title={
          isQuick ? (
            <span className="inline-flex items-center gap-2">
              <Icon name="zap" size={26} strokeWidth={2.2} className="text-warn" />
              {docType === 'order' ? 'Pedido rápido' : 'Orçamento rápido'}
            </span>
          ) : docType === 'order' ? (
            'Novo pedido'
          ) : (
            'Novo orçamento'
          )
        }
        subtitle={
          isQuick
            ? 'Escolha o tipo e o cliente; na próxima tela você digita os itens com nome, preço e quantidade.'
            : 'Escolha o tipo e o cliente para começar.'
        }
        actions={
          <button
            type="button"
            onClick={() => {
              const next = new URLSearchParams(params)
              next.set('mode', isQuick ? 'standard' : 'quick')
              setParams(next, { replace: true })
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-link hover:text-link-hover focus-visible:outline-2 focus-visible:outline-mint-dark lg:min-h-9"
          >
            {isQuick ? (
              'Usar itens do catálogo'
            ) : (
              <>
                <Icon name="zap" size={15} strokeWidth={2.2} /> Fazer um rápido
              </>
            )}
          </button>
        }
      />
      <Card className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-label">Tipo de documento</span>
          <Segmented
            label="Tipo de documento"
            options={DOC_TYPE_OPTIONS}
            value={docType}
            onChange={setDocType}
            tone="light"
            size="lg"
            className="self-start"
          />
        </div>
        <CustomerPicker
          customers={customers}
          choice={customerChoice}
          onChoice={setCustomerChoice}
          newName={newName}
          onNewName={setNewName}
          newContact={newContact}
          onNewContact={setNewContact}
          error={error}
        />
        <SellerField
          sellers={sellers}
          sellerId={seller.id}
          commissionRate={seller.rate}
          defaultRate={org.default_commission_rate}
          onChange={(id, rate) => setSeller({ id, rate })}
          commissionError={commissionError}
        />
        <div className="flex flex-wrap gap-3">
          <Button size="lg" disabled={submitting} onClick={() => void handleCreate()}>
            {isQuick ? <Icon name="zap" size={17} strokeWidth={2.2} /> : null}
            {submitting ? 'Criando…' : docType === 'order' ? 'Criar pedido' : 'Criar orçamento'}
          </Button>
          <Button size="lg" variant="secondary" onClick={() => void navigate('/quotes')}>
            Cancelar
          </Button>
        </div>
      </Card>
      <NewQuoteChooser
        open={chooserOpen}
        onChoose={chooseMode}
        // O <dialog> também dispara "close" quando fecha depois de uma escolha: só assume o
        // padrão se o usuário fechou sem escolher (Esc, X ou fundo).
        onClose={() => {
          if (chooserOpen) chooseMode('standard')
        }}
      />
    </PageBody>
  )
}
