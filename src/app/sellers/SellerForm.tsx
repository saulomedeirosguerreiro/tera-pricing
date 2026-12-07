import { zodResolver } from '@hookform/resolvers/zod'
import { useState, type ChangeEvent } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '../../components/Button'
import { displayNameFromEmail } from '../../components/layout/nav'
import { SelectField, TextField } from '../../components/TextField'
import type { OrgMember } from '../../lib/api/members'
import { createSeller, updateSeller, type Seller } from '../../lib/api/sellers'
import { formatDocument, formatPhone, maskDocument, maskPhone } from '../../lib/br'
import { COMMISSION_MAX, COMMISSION_MIN } from '../../lib/quotes/commission'
import { asNumber } from '../quotes/form/shared'
import { friendlyError } from '../../lib/errors'
import { sellerSchema, type SellerFormValues, type SellerInput } from '../../lib/validation/sellers'

type SellerFormProps = {
  orgId: string
  seller?: Seller
  /** Membros da equipe, para ligar o vendedor a um login (opcional). */
  members: OrgMember[]
  /** user_ids já ligados a outro vendedor (não podem repetir). */
  takenUserIds: Set<string>
  /** % sugerido para vendedor novo (padrão da empresa). */
  defaultCommissionRate: number
  onCreated: (seller: Seller) => void | Promise<void>
  onChanged: () => void | Promise<void>
  onSaved?: () => void
  onDelete?: () => void
  onCancel?: () => void
}

const emptyToNull = (value: string | null) => (value == null || value.trim() === '' ? null : value)

export function SellerForm({
  orgId,
  seller,
  members,
  takenUserIds,
  defaultCommissionRate,
  onCreated,
  onChanged,
  onSaved,
  onDelete,
  onCancel,
}: SellerFormProps) {
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SellerFormValues, unknown, SellerInput>({
    resolver: zodResolver(sellerSchema),
    defaultValues: {
      name: seller?.name ?? '',
      phone: seller?.phone ? formatPhone(seller.phone) : null,
      email: seller?.email ?? null,
      document: seller?.document ? formatDocument(seller.document) : null,
      pix_key: seller?.pix_key ?? null,
      user_id: seller?.user_id ?? null,
      default_commission_rate: seller?.default_commission_rate ?? defaultCommissionRate,
    },
  })

  async function onSubmit(values: SellerInput) {
    setError(null)
    setSaved(false)
    try {
      if (seller) {
        await updateSeller(seller.id, values)
        await onChanged()
        setSaved(true)
        onSaved?.()
      } else {
        await onCreated(await createSeller(orgId, values))
      }
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível salvar.'))
    }
  }

  const optional = { setValueAs: emptyToNull }
  // Máscara enquanto digita: troca o texto do campo antes do react-hook-form ler.
  const masked = (name: 'phone' | 'document', mask: (value: string) => string) => {
    const field = register(name, optional)
    return {
      ...field,
      onChange: (e: ChangeEvent<HTMLInputElement>) => {
        e.target.value = mask(e.target.value)
        return field.onChange(e)
      },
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
          wrapperClassName="sm:col-span-2"
          error={errors.name?.message}
          {...register('name')}
        />
        <TextField
          label="WhatsApp / telefone"
          type="tel"
          inputMode="tel"
          placeholder="(11) 98888-7777"
          autoComplete="off"
          maxLength={19}
          className="text-base sm:text-sm"
          error={errors.phone?.message}
          {...masked('phone', maskPhone)}
        />
        <TextField
          label="E-mail"
          type="email"
          inputMode="email"
          autoComplete="off"
          className="text-base sm:text-sm"
          error={errors.email?.message}
          {...register('email', optional)}
        />
        <TextField
          label="CPF / CNPJ"
          inputMode="text"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="CPF ou CNPJ"
          hint={errors.document ? undefined : 'Aceita o CNPJ alfanumérico (com letras).'}
          autoComplete="off"
          maxLength={18}
          className="text-base sm:text-sm"
          error={errors.document?.message}
          {...masked('document', maskDocument)}
        />
        <TextField
          label="Chave Pix"
          placeholder="CPF, e-mail, telefone ou chave aleatória"
          autoComplete="off"
          className="text-base sm:text-sm"
          error={errors.pix_key?.message}
          {...register('pix_key', optional)}
        />
        <TextField
          label="Comissão padrão (%)"
          type="number"
          inputMode="decimal"
          step="0.5"
          min={COMMISSION_MIN}
          max={COMMISSION_MAX}
          hint={
            errors.default_commission_rate
              ? undefined
              : `De ${COMMISSION_MIN}% a ${COMMISSION_MAX}%. Vem preenchida nos pedidos deste vendedor.`
          }
          className="text-base sm:text-sm"
          error={errors.default_commission_rate?.message}
          {...register('default_commission_rate', { setValueAs: asNumber })}
        />
        <SelectField
          label="Membro da equipe (opcional)"
          hint="Quando esse membro cria um orçamento, ele já vem como vendedor."
          className="max-sm:text-base"
          wrapperClassName="sm:col-span-2"
          {...register('user_id', optional)}
        >
          <option value="">Nenhum (vendedor sem login)</option>
          {members.map((member) => (
            <option
              key={member.userId}
              value={member.userId}
              disabled={takenUserIds.has(member.userId) && member.userId !== seller?.user_id}
            >
              {displayNameFromEmail(member.email)} · {member.email}
            </option>
          ))}
        </SelectField>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      ) : null}

      <div className="mt-1 flex flex-wrap items-center justify-between gap-2.5 border-t border-divider pt-4">
        {seller && onDelete ? (
          <Button variant="danger" onClick={onDelete} className="max-sm:h-11">
            Excluir vendedor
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
            {isSubmitting ? 'Salvando…' : seller ? 'Salvar alterações' : 'Criar vendedor'}
          </Button>
        </div>
      </div>
    </form>
  )
}
