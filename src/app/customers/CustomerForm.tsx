import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '../../components/Button'
import { Icon } from '../../components/icons'
import { TextField } from '../../components/TextField'
import { Avatar } from '../../components/ui/Avatar'
import { publicAssetUrl } from '../../lib/api/organizations'
import {
  createCustomer,
  updateCustomer,
  updateCustomerImagePath,
  uploadCustomerImage,
  type Customer,
} from '../../lib/api/customers'
import { friendlyError } from '../../lib/errors'
import { customerSchema, type CustomerInput } from '../../lib/validation/customers'

type CustomerFormProps = {
  orgId: string
  customer?: Customer
  /** Cliente novo criado: a página passa a mostrá-lo (libera o envio de foto). */
  onCreated: (customer: Customer) => void | Promise<void>
  /** Dados ou foto mudaram: recarregar a lista. */
  onChanged: () => void | Promise<void>
  /** Alterações salvas num cliente existente. */
  onSaved?: () => void
  onDelete?: () => void
  onCancel?: () => void
}

export function CustomerForm({
  orgId,
  customer,
  onCreated,
  onChanged,
  onSaved,
  onDelete,
  onCancel,
}: CustomerFormProps) {
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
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
    setSaved(false)
    try {
      if (customer) {
        await updateCustomer(customer.id, values)
        await onChanged()
        setSaved(true)
        onSaved?.()
      } else {
        await onCreated(await createCustomer(orgId, values))
      }
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível salvar.'))
    }
  }

  async function handleImageChange(file: File | null) {
    if (!file || !customer) return
    setUploading(true)
    setError(null)
    try {
      const path = await uploadCustomerImage(orgId, customer.id, file)
      await updateCustomerImagePath(customer.id, path)
      await onChanged()
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível enviar a foto.'))
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      noValidate
      className="flex flex-col gap-4"
    >
      <div className="grid gap-3.5 sm:grid-cols-2">
        <TextField
          label="Nome"
          autoComplete="off"
          className="text-base sm:text-sm"
          error={errors.name?.message}
          {...register('name')}
        />
        <TextField
          label="Contato"
          placeholder="Telefone, e-mail ou pessoa de contato"
          autoComplete="off"
          className="text-base sm:text-sm"
          error={errors.contact?.message}
          {...register('contact', { setValueAs: (value: string) => (value === '' ? null : value) })}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Avatar
          name={customer?.name ?? '?'}
          src={customer?.image_path ? publicAssetUrl(customer.image_path) : null}
          size={40}
          shape="rounded"
        />
        {customer ? (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              aria-label="Foto ou logo do cliente"
              onChange={(e) => void handleImageChange(e.target.files?.[0] ?? null)}
            />
            <Button
              variant="secondary"
              size="sm"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              <Icon name="upload" size={15} />
              {uploading ? 'Enviando…' : customer.image_path ? 'Trocar foto' : 'Enviar foto / logo'}
            </Button>
          </>
        ) : (
          <p className="text-xs text-muted">Salve o cliente para poder enviar uma foto.</p>
        )}
      </div>

      {error ? (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      ) : null}

      <div className="mt-1 flex flex-wrap items-center justify-between gap-2.5 border-t border-divider pt-4">
        {customer && onDelete ? (
          <Button variant="danger" onClick={onDelete} className="max-sm:h-11">
            Excluir cliente
          </Button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2.5">
          {saved ? (
            <span role="status" className="text-sm text-link">
              Salvo.
            </span>
          ) : null}
          {onCancel ? (
            <Button variant="secondary" onClick={onCancel} className="max-sm:h-11">
              Cancelar
            </Button>
          ) : null}
          <Button type="submit" disabled={isSubmitting} className="max-sm:h-11">
            {isSubmitting ? 'Salvando…' : customer ? 'Salvar alterações' : 'Criar cliente'}
          </Button>
        </div>
      </div>
    </form>
  )
}
