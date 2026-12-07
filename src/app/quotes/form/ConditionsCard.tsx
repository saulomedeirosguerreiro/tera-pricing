import { useFormContext } from 'react-hook-form'
import { TextAreaField, TextField } from '../../../components/TextField'
import { Card, CardHeader } from '../../../components/ui/Card'
import { Segmented } from '../../../components/ui/Segmented'
import { deliveryText } from '../../../lib/quotes/delivery'
import type { QuoteFormInput } from '../../../lib/validation/quotes'
import type { Seller } from '../../../lib/api/sellers'
import { CustomerPicker } from './CustomerPicker'
import { SellerField } from './SellerField'
import { PaymentMethodsField } from './PaymentMethodsField'
import { MOBILE_INPUT, asNullableNumber, asNumber } from './shared'

type CustomerProps = Parameters<typeof CustomerPicker>[0]
type SellerProps = { sellers: Seller[]; defaultRate: number }

/** Só dígitos: bloqueia decimal, sinal e notação científica que o input number aceitaria. */
const BLOCKED_KEYS = new Set(['.', ',', 'e', 'E', '+', '-'])

/** "Cliente e condições": cliente, contato, validade, pagamento, entrega, observações e imagens. */
export function ConditionsCard({
  customer,
  seller,
}: {
  customer: CustomerProps
  seller: SellerProps
}) {
  const {
    register,
    watch,
    setValue,
    formState: { errors },
  } = useFormContext<QuoteFormInput>()
  const paymentMethods = watch('payment_methods')
  const sellerId = watch('seller_id')
  const commissionRate = watch('commission_rate')
  const deliveryDays = watch('delivery_days')
  const hasArtwork = watch('has_artwork')
  const deliveryPreview = deliveryText(deliveryDays, hasArtwork)
  const hasDeadline = deliveryDays != null && !Number.isNaN(deliveryDays)

  return (
    <Card className="p-4 sm:p-[22px]">
      <CardHeader title="Cliente e condições" />
      <div className="grid gap-4 sm:grid-cols-2">
        <CustomerPicker {...customer} wrapperClassName="sm:col-span-2" />
        <SellerField
          sellers={seller.sellers}
          sellerId={sellerId}
          commissionRate={commissionRate}
          defaultRate={seller.defaultRate}
          onChange={(id, rate) => {
            setValue('seller_id', id, { shouldDirty: true })
            setValue('commission_rate', rate, { shouldDirty: true, shouldValidate: !!id })
          }}
          commissionError={errors.commission_rate?.message}
          className="sm:col-span-2"
        />
        <TextField
          label="Contato deste pedido"
          placeholder="pessoa, telefone ou e-mail"
          className={MOBILE_INPUT}
          {...register('client_contact')}
        />
        <TextField
          label="Validade (dias)"
          type="number"
          step="1"
          inputMode="numeric"
          error={errors.validity_days?.message}
          className={MOBILE_INPUT}
          {...register('validity_days', { setValueAs: asNumber })}
        />
        <TextField label="Pagamento" className={MOBILE_INPUT} {...register('payment_terms')} />
        <TextField label="Entrega" className={MOBILE_INPUT} {...register('delivery_terms')} />
        <div className="flex flex-col gap-2 sm:col-span-2">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <TextField
              label="Prazo de entrega (dias úteis)"
              type="number"
              step="1"
              min="1"
              inputMode="numeric"
              placeholder="Ex.: 7"
              error={errors.delivery_days?.message}
              className={MOBILE_INPUT}
              onKeyDown={(e) => {
                if (BLOCKED_KEYS.has(e.key)) e.preventDefault()
              }}
              {...register('delivery_days', { setValueAs: asNullableNumber })}
            />
            <div className={`flex flex-col gap-1.5 ${hasDeadline ? '' : 'opacity-50'}`}>
              <span className="text-[13px] font-medium text-label">Possui arte?</span>
              <fieldset disabled={!hasDeadline} className="contents">
                <Segmented
                  label="Possui arte?"
                  tone="light"
                  className="w-full max-sm:[&>button]:h-9 sm:w-[160px]"
                  options={[
                    { value: 'yes', label: 'Sim' },
                    { value: 'no', label: 'Não' },
                  ]}
                  value={hasArtwork ? 'yes' : 'no'}
                  onChange={(next) =>
                    setValue('has_artwork', next === 'yes', { shouldDirty: true })
                  }
                />
              </fieldset>
            </div>
          </div>
          {deliveryPreview ? (
            <p className="text-[13px] leading-snug text-muted">{deliveryPreview}</p>
          ) : null}
        </div>
        <div className="sm:col-span-2">
          <PaymentMethodsField
            value={paymentMethods}
            onChange={(next) => setValue('payment_methods', next, { shouldDirty: true })}
          />
        </div>
        <TextAreaField
          label="Observações"
          wrapperClassName="sm:col-span-2"
          className="max-sm:text-base"
          {...register('notes')}
        />
        <label className="flex min-h-11 items-center gap-3 text-sm text-label sm:col-span-2">
          <input
            type="checkbox"
            className="h-5 w-5 accent-mint-dark"
            {...register('show_images')}
          />
          Mostrar imagens no PDF
        </label>
      </div>
    </Card>
  )
}
