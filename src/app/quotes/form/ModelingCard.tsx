import { useFormContext } from 'react-hook-form'
import { TextField } from '../../../components/TextField'
import { Card, CardHeader } from '../../../components/ui/Card'
import { Segmented } from '../../../components/ui/Segmented'
import type { QuoteFormInput } from '../../../lib/validation/quotes'
import { MOBILE_INPUT, asNullableNumber, asNumber } from './shared'

const MODE_OPTIONS = [
  { value: 'hours', label: 'Por hora' },
  { value: 'fixed', label: 'Valor fechado' },
] as const

/** Modelagem 3D cobrada como serviço avulso: por hora ou valor fechado. */
export function ModelingCard({ defaultModelRate }: { defaultModelRate: number }) {
  const { register, watch, setValue } = useFormContext<QuoteFormInput>()
  const modelingOn = watch('modeling_on')
  const modelingMode = watch('modeling_mode')

  return (
    <Card className="p-4 sm:p-[22px]">
      <CardHeader
        title="Modelagem 3D"
        subtitle="Serviço avulso somado ao total do documento."
        action={
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[13px] font-medium text-label">
            <span>Cobrar</span>
            <span className="relative inline-flex">
              <input
                type="checkbox"
                role="switch"
                aria-label="Cobrar modelagem 3D"
                className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                {...register('modeling_on')}
              />
              <span
                aria-hidden="true"
                className="h-6 w-11 rounded-full bg-dash transition-colors peer-checked:bg-mint-dark peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-mint-dark"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5"
              />
            </span>
          </label>
        }
      />
      {modelingOn ? (
        <div className="flex flex-col gap-4">
          <Segmented
            label="Forma de cobrança"
            options={[...MODE_OPTIONS]}
            value={modelingMode}
            onChange={(mode) => setValue('modeling_mode', mode, { shouldDirty: true })}
            tone="light"
            size="lg"
            className="self-start"
          />
          <div className="grid gap-4 sm:grid-cols-3">
            {modelingMode === 'fixed' ? (
              <TextField
                label="Valor da modelagem (R$)"
                type="number"
                step="0.01"
                inputMode="decimal"
                className={MOBILE_INPUT}
                {...register('modeling_fixed', { setValueAs: asNumber })}
              />
            ) : (
              <>
                <TextField
                  label="Horas de modelagem"
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  className={MOBILE_INPUT}
                  {...register('modeling_hours', { setValueAs: asNumber })}
                />
                <TextField
                  label={`Valor da hora (vazio usa R$ ${defaultModelRate}/h)`}
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="padrão"
                  className={MOBILE_INPUT}
                  {...register('modeling_rate', { setValueAs: asNullableNumber })}
                />
              </>
            )}
            <TextField
              label="Prazo (dias)"
              type="number"
              step="1"
              inputMode="numeric"
              className={MOBILE_INPUT}
              {...register('modeling_days', { setValueAs: asNumber })}
            />
          </div>
          <TextField
            label="Descrição no orçamento"
            className={MOBILE_INPUT}
            {...register('modeling_desc')}
          />
        </div>
      ) : null}
    </Card>
  )
}
