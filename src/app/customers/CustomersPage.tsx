import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState } from '../../components/EmptyState'
import { TextField } from '../../components/TextField'
import { publicAssetUrl } from '../../lib/api/organizations'
import {
  createCustomer,
  deleteCustomer,
  listCustomers,
  updateCustomer,
  updateCustomerImagePath,
  uploadCustomerImage,
  type Customer,
} from '../../lib/api/customers'
import { friendlyError } from '../../lib/errors'
import { useOrg } from '../../lib/org/OrgProvider'
import { customerSchema, type CustomerInput } from '../../lib/validation/customers'

export default function CustomersPage() {
  const { activeMembership } = useOrg()
  const org = activeMembership?.organization
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState<Customer | null | 'new'>(null)

  const {
    data: customers,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['customers', org?.id],
    queryFn: () => listCustomers(org!.id),
    enabled: !!org,
  })

  if (!org) return null
  const orgId = org.id

  async function invalidate() {
    await queryClient.invalidateQueries({ queryKey: ['customers', orgId] })
  }

  async function handleDelete(customer: Customer) {
    if (!window.confirm(`Excluir "${customer.name}"? Orçamentos já feitos continuam intactos.`))
      return
    await deleteCustomer(customer.id)
    if (selected !== 'new' && selected?.id === customer.id) setSelected(null)
    await invalidate()
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-6 p-6 sm:grid-cols-[1fr_1.2fr]">
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h1 className="font-display text-2xl font-bold text-ink">Clientes</h1>
          <Button onClick={() => setSelected('new')}>+ Novo cliente</Button>
        </div>
        {isLoading ? (
          <p className="text-sm text-muted">Carregando…</p>
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : customers && customers.length === 0 ? (
          <EmptyState
            title="Nenhum cliente cadastrado ainda."
            action={<Button onClick={() => setSelected('new')}>+ Novo cliente</Button>}
          />
        ) : (
          <ul className="space-y-2">
            {customers?.map((customer) => (
              <li
                key={customer.id}
                className="flex items-center justify-between rounded-xl border border-line bg-card p-3"
              >
                <button
                  type="button"
                  className="flex flex-1 items-center gap-3 rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
                  onClick={() => setSelected(customer)}
                >
                  {customer.image_path ? (
                    <img
                      src={publicAssetUrl(customer.image_path)}
                      alt=""
                      className="h-10 w-10 rounded-lg border border-line object-contain"
                    />
                  ) : (
                    <div className="h-10 w-10 rounded-lg border border-dashed border-line" />
                  )}
                  <span>
                    <span className="block font-medium text-ink">{customer.name}</span>
                    {customer.contact ? (
                      <span className="block text-xs text-muted">{customer.contact}</span>
                    ) : null}
                  </span>
                </button>
                <Button variant="ghost" onClick={() => void handleDelete(customer)}>
                  Excluir
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {selected ? (
        <CustomerForm
          key={selected === 'new' ? 'new' : selected.id}
          orgId={orgId}
          customer={selected === 'new' ? undefined : selected}
          onSaved={() => {
            void invalidate()
            setSelected(null)
          }}
          onCancel={() => setSelected(null)}
        />
      ) : (
        <p className="self-start text-sm text-muted">
          Selecione um cliente para editar, ou crie um novo.
        </p>
      )}
    </div>
  )
}

function CustomerForm({
  orgId,
  customer,
  onSaved,
  onCancel,
}: {
  orgId: string
  customer?: Customer
  onSaved: () => void
  onCancel: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [savedCustomer, setSavedCustomer] = useState<Customer | undefined>(customer)
  const [uploading, setUploading] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CustomerInput>({
    resolver: zodResolver(customerSchema),
    defaultValues: { name: customer?.name ?? '', contact: customer?.contact ?? '' },
  })

  async function onSubmit(values: CustomerInput) {
    setError(null)
    try {
      if (savedCustomer) {
        await updateCustomer(savedCustomer.id, values)
        onSaved()
      } else {
        const created = await createCustomer(orgId, values)
        setSavedCustomer(created)
      }
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível salvar.'))
    }
  }

  async function handleImageChange(file: File | null) {
    if (!file || !savedCustomer) return
    setUploading(true)
    setError(null)
    try {
      const path = await uploadCustomerImage(orgId, savedCustomer.id, file)
      await updateCustomerImagePath(savedCustomer.id, path)
      setSavedCustomer({ ...savedCustomer, image_path: path })
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível enviar a foto.'))
    } finally {
      setUploading(false)
    }
  }

  return (
    <section className="h-fit rounded-2xl border border-line bg-card p-5">
      <h2 className="mb-3 text-sm font-semibold text-ink">
        {savedCustomer ? 'Editar cliente' : 'Novo cliente'}
      </h2>
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} noValidate className="space-y-4">
        <TextField label="Nome" error={errors.name?.message} {...register('name')} />
        <TextField
          label="Contato"
          placeholder="telefone, e-mail ou pessoa de contato"
          error={errors.contact?.message}
          {...register('contact', {
            setValueAs: (value: string) => (value === '' ? null : value),
          })}
        />
        {savedCustomer ? (
          <label className="flex flex-col gap-1 text-sm font-medium text-muted">
            Foto / logo
            <input
              type="file"
              accept="image/*"
              disabled={uploading}
              onChange={(e) => void handleImageChange(e.target.files?.[0] ?? null)}
            />
          </label>
        ) : (
          <p className="text-xs text-muted">Salve o cliente para poder enviar uma foto.</p>
        )}
        {error ? <p className="text-sm text-bad">{error}</p> : null}
        <div className="flex gap-3">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : savedCustomer ? 'Salvar' : 'Criar cliente'}
          </Button>
          <Button type="button" variant="ghost" onClick={onCancel}>
            {savedCustomer ? 'Fechar' : 'Cancelar'}
          </Button>
        </div>
      </form>
    </section>
  )
}
