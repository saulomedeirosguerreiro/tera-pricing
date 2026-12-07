import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/ui/Card'
import { PageBody, PageHeader } from '../../../components/ui/PageHeader'
import { Segmented } from '../../../components/ui/Segmented'
import { createCustomer, type Customer } from '../../../lib/api/customers'
import type { Organization } from '../../../lib/api/organizations'
import { createQuote } from '../../../lib/api/quotes'
import { friendlyError } from '../../../lib/errors'
import { newCustomerNameSchema } from '../../../lib/validation/quotes'
import { CustomerPicker } from './CustomerPicker'

type DocType = 'quote' | 'order'

const DOC_TYPE_OPTIONS: { value: DocType; label: string }[] = [
  { value: 'quote', label: 'Orçamento' },
  { value: 'order', label: 'Pedido' },
]

type NewQuoteFormProps = {
  orgId: string
  customers: Customer[]
  org: Organization
  userId: string | null
}

/** Fluxo de criação: tipo + cliente (existente ou novo). `?customer=<id>` pré-seleciona o cliente. */
export function NewQuoteForm({ orgId, customers, org, userId }: NewQuoteFormProps) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const presetCustomer = customers.find((c) => c.id === params.get('customer'))
  const [docType, setDocType] = useState<DocType>('quote')
  const [customerChoice, setCustomerChoice] = useState(presetCustomer?.id ?? 'new')
  const [newName, setNewName] = useState('')
  const [newContact, setNewContact] = useState('')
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
    })
    return { id: created.id, name: created.name }
  }

  async function handleCreate() {
    setError(null)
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
      })
      void navigate(`/quotes/${created.id}`, { replace: true })
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível criar o orçamento.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PageBody width="max-w-[640px]">
      <PageHeader title="Novo orçamento" subtitle="Escolha o tipo e o cliente para começar." />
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
        <div className="flex flex-wrap gap-3">
          <Button size="lg" disabled={submitting} onClick={() => void handleCreate()}>
            {submitting ? 'Criando…' : 'Criar orçamento'}
          </Button>
          <Button size="lg" variant="secondary" onClick={() => void navigate('/quotes')}>
            Cancelar
          </Button>
        </div>
      </Card>
    </PageBody>
  )
}
