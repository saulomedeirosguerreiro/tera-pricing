import { useFormContext } from 'react-hook-form'
import { TextAreaField, TextField } from '../../../components/TextField'
import { Card, CardHeader } from '../../../components/ui/Card'
import type { QuoteFormInput } from '../../../lib/validation/quotes'
import type { Seller } from '../../../lib/api/sellers'
import { CustomerPicker } from './CustomerPicker'
import { SellerField } from './SellerField'
import { PaymentMethodsField } from './PaymentMethodsField'
import { MOBILE_INPUT, asNumber } from './shared'

type CustomerProps = Parameters<typeof CustomerPicker>[0]
type SellerProps = { sellers: Seller[]; defaultRate: number }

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
