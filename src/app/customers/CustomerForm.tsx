import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '../../components/Button'
import { TextField } from '../../components/TextField'
import { Avatar } from '../../components/ui/Avatar'
import { ImageDropzone } from '../../components/ui/ImageDropzone'
import { publicAssetUrl } from '../../lib/api/organizations'
import {
  createCustomer,
  setCustomerImage,
  updateCustomer,
  uploadCustomerImage,
  type Customer,
} from '../../lib/api/customers'
import { friendlyError } from '../../lib/errors'
import { fitImage } from '../../lib/images'
import { customerSchema, type CustomerInput } from '../../lib/validation/customers'
import { useConfirm } from '../../components/ui/ConfirmDialog'
import { track } from '../../lib/analytics/ga'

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
  // New customer: the image is picked before saving and uploaded right after the customer exists.
  const [pending, setPending] = useState<{ file: File; url: string } | null>(null)
  const pendingUrl = pending?.url
  useEffect(() => (pendingUrl ? () => URL.revokeObjectURL(pendingUrl) : undefined), [pendingUrl])
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CustomerInput>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: customer?.name ?? '',
      contact: customer?.contact ?? '',
      show_name_with_logo: customer?.show_name_with_logo ?? true,
    },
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
        const created = await createCustomer(orgId, values)
        track('customer_created')
        if (pending) {
          try {
            const path = await uploadCustomerImage(orgId, created.id, pending.file)
            await setCustomerImage(created, path)
            created.image_path = path
          } catch {
            // The customer is saved; the image can be sent again from the customer's own form.
          }
        }
        await onCreated(created)
      }
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível salvar.'))
    }
  }

  async function handleImageChange(file: File) {
    setError(null)
    const image = await fitImage(file)
    if (!customer) {
      setPending({ file: image, url: URL.createObjectURL(image) })
      return
    }
    setUploading(true)
    try {
      const path = await uploadCustomerImage(orgId, customer.id, image)
      await setCustomerImage(customer, path)
      await onChanged()
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível enviar a foto.'))
    } finally {
      setUploading(false)
    }
  }

  const confirm = useConfirm()
  async function removeImage() {
    if (!customer) {
      setPending(null)
      return
    }
    if (!(await confirm({ title: 'Remover a foto do cliente?', confirmLabel: 'Remover foto' })))
      return
    setError(null)
    setUploading(true)
    try {
      await setCustomerImage(customer, null)
      await onChanged()
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível remover a foto.'))
    } finally {
      setUploading(false)
    }
  }

  const imageUrl = customer
    ? customer.image_path
      ? publicAssetUrl(customer.image_path)
      : null
    : (pending?.url ?? null)

  return (
    <form
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      noValidate
      className="flex flex-col gap-4"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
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

      <div className="flex flex-col gap-1.5">
        <ImageDropzone
          label="Foto ou logo do cliente"
          hint="Opcional · aparece nos orçamentos, nos pedidos e no PDF"
          previewUrl={imageUrl}
          placeholder={
            <Avatar name={customer?.name ?? '?'} size={48} shape="rounded" variant="soft" />
          }
          uploading={uploading}
          maxSizeMb={10}
          onFile={(file) => void handleImageChange(file)}
        />
        {imageUrl ? (
          <button
            type="button"
            disabled={uploading}
            onClick={() => void removeImage()}
            className="self-start text-[13px] font-semibold text-danger hover:underline disabled:opacity-50 max-sm:min-h-11"
          >
            Remover foto
          </button>
        ) : null}
        {/* Só faz sentido com imagem: sem logo o PDF mostra sempre o nome. */}
        {imageUrl ? (
          <label className="mt-1 flex cursor-pointer items-start gap-2.5 text-sm text-ink max-sm:min-h-11">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 shrink-0 accent-mint-dark"
              {...register('show_name_with_logo')}
            />
            <span>
              <span className="block font-medium">Mostrar o nome ao lado da logo no PDF</span>
              <span className="block text-[13px] text-muted">
                Desmarque se a logo já traz o nome do cliente escrito, para ele não aparecer
                repetido.
              </span>
            </span>
          </label>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-4">
        {customer && onDelete ? (
          <Button variant="danger" onClick={onDelete} className="max-sm:h-11">
            Excluir cliente
          </Button>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-3">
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
