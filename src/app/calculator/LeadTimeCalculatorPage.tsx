import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Button } from '../../components/Button'
import { Icon } from '../../components/icons'
import { TextField } from '../../components/TextField'
import { Card, CardHeader } from '../../components/ui/Card'
import { PageBody, PageHeader } from '../../components/ui/PageHeader'
import {
  DEFAULT_LEAD_TIME_PARAMS,
  leadTime,
  type LeadTimeParams,
  type LeadTimeResult,
} from '../../lib/calc/leadTime'
import { parsePieceTime } from '../../lib/calc/pieceTime'
import { minutesLabel } from '../../lib/format'
import { useOrg } from '../../lib/org/OrgProvider'
import { MOBILE_INPUT } from '../products/formShared'
import { readLeadTimeParams, saveLeadTimeParams } from './leadTimeStorage'

type FormValues = { pieces: string; hoursPerPiece: string } & Record<keyof LeadTimeParams, string>

const PARAM_FIELDS: {
  name: keyof LeadTimeParams
  label: string
  hint: string
  decimal?: boolean
}[] = [
  { name: 'printers', label: 'Impressoras', hint: 'Máquinas imprimindo o pedido' },
  { name: 'hoursPerDay', label: 'Horas por dia', hint: 'Por impressora', decimal: true },
  { name: 'failRatePct', label: 'Taxa de falha (%)', hint: 'Reimpressões', decimal: true },
  { name: 'queueDays', label: 'Fila (dias úteis)', hint: 'Antes de começar' },
  { name: 'finishingDays', label: 'Acabamento (dias úteis)', hint: 'Depois de imprimir' },
  { name: 'shippingDays', label: 'Envio (dias úteis)', hint: 'Até o cliente' },
  {
    name: 'rangePct',
    label: 'Faixa para o cliente (%)',
    hint: 'Folga sobre o prazo',
    decimal: true,
  },
]

/** "2,5" e "2.5" -> 2.5; vazio -> NaN. */
const toNumber = (value: string | undefined) =>
  value == null || value.trim() === '' ? NaN : Number(value.replace(',', '.'))

const toStrings = (params: LeadTimeParams) =>
  Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) as Record<
    keyof LeadTimeParams,
    string
  >

function formatDate(date: Date, today: Date) {
  const text = date.toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric',
  })
  return text.replace('.', '')
}

const daysText = (n: number) => `${n} ${n === 1 ? 'dia útil' : 'dias úteis'}`

function rangeText(result: LeadTimeResult) {
  return result.maxBusinessDays > result.businessDays
    ? `${result.businessDays} a ${daysText(result.maxBusinessDays)}`
    : daysText(result.businessDays)
}

/** Calculadora de estimativa de prazo: só uma estimativa para o cliente, nada é gravado. */
export default function LeadTimeCalculatorPage() {
  const { activeMembership } = useOrg()
  const orgId = activeMembership?.organizationId ?? 'default'
  const [copied, setCopied] = useState(false)

  const { register, control, reset, getValues } = useForm<FormValues>({
    defaultValues: { pieces: '', hoursPerPiece: '', ...toStrings(readLeadTimeParams(orgId)) },
  })
  const values = useWatch({ control })

  const params = useMemo<LeadTimeParams>(
    () => ({
      printers: toNumber(values.printers),
      hoursPerDay: toNumber(values.hoursPerDay),
      failRatePct: toNumber(values.failRatePct),
      queueDays: toNumber(values.queueDays),
      finishingDays: toNumber(values.finishingDays),
      shippingDays: toNumber(values.shippingDays),
      rangePct: toNumber(values.rangePct),
    }),
    [values],
  )
  const pieces = toNumber(values.pieces)
  // O tempo por peça vem como a pessoa escreve ("2h30m", "45m", "2,5"); o cálculo usa horas.
  const minutesPerPiece = parsePieceTime(values.hoursPerPiece)
  const hoursPerPiece = minutesPerPiece / 60
  const invalidTime = Number.isNaN(minutesPerPiece)
  const today = useMemo(() => new Date(), [])
  const result = leadTime(pieces, hoursPerPiece, params, today)

  useEffect(() => {
    if (Object.values(params).every(Number.isFinite)) saveLeadTimeParams(orgId, params)
  }, [orgId, params])

  const missingOrder = !(pieces > 0) || !(hoursPerPiece > 0)
  const clientText = result
    ? `Prazo estimado: ${rangeText(result)} (entrega entre ${formatDate(result.from, today)} e ${formatDate(result.to, today)}).`
    : ''

  async function copy() {
    if (!clientText) return
    try {
      await navigator.clipboard.writeText(clientText)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  function restoreDefaults() {
    reset({ ...getValues(), ...toStrings(DEFAULT_LEAD_TIME_PARAMS) })
  }

  return (
    <PageBody width="max-w-[1100px]">
      <PageHeader
        title="Calculadora de prazo"
        subtitle="Estimativa de entrega para passar ao cliente. Nada aqui é salvo em orçamentos."
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6">
        <Card className="p-4 sm:p-[22px] lg:col-start-1 lg:row-start-1">
          <CardHeader title="Pedido" subtitle="Quantidade e tempo de impressão de cada peça" />
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label="Peças"
              inputMode="numeric"
              autoComplete="off"
              placeholder="ex.: 100"
              autoFocus
              className={MOBILE_INPUT}
              {...register('pieces')}
            />
            <TextField
              label="Tempo por peça"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="ex.: 2h30m"
              className={MOBILE_INPUT}
              hint={
                minutesPerPiece > 0
                  ? `= ${minutesLabel(minutesPerPiece)} por peça`
                  : 'Aceita 2h30m, 45m ou 2,5 (horas)'
              }
              error={invalidTime ? 'Use, por exemplo, 2h30m, 45m ou 2,5.' : undefined}
              {...register('hoursPerPiece')}
            />
          </div>
        </Card>

        <Card className="order-last p-4 sm:p-[22px] lg:order-none lg:col-start-1 lg:row-start-2">
          <CardHeader
            title="Parâmetros da estimativa"
            subtitle="Ficam salvos neste navegador"
            action={
              <Button variant="plain" size="sm" onClick={restoreDefaults}>
                Restaurar padrões
              </Button>
            }
          />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            {PARAM_FIELDS.map((field) => (
              <TextField
                key={field.name}
                label={field.label}
                hint={field.hint}
                inputMode={field.decimal ? 'decimal' : 'numeric'}
                autoComplete="off"
                className={MOBILE_INPUT}
                error={Number.isFinite(params[field.name]) ? undefined : 'Informe um número.'}
                {...register(field.name)}
              />
            ))}
          </div>
        </Card>

        <Card
          className="p-4 sm:p-[22px] lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start"
          aria-live="polite"
        >
          <CardHeader title="Estimativa" />
          {result ? (
            <div className="flex flex-col gap-4">
              <div className="rounded-xl bg-ink p-4 text-white">
                <p className="text-xs text-on-dark-2">Prazo em dias úteis</p>
                <p className="font-display text-[26px] font-bold tracking-tight">
                  {rangeText(result)}
                </p>
                <p className="mt-1 text-sm text-on-dark">
                  Entrega estimada entre{' '}
                  <strong className="text-mint">{formatDate(result.from, today)}</strong> e{' '}
                  <strong className="text-mint">{formatDate(result.to, today)}</strong>
                </p>
              </div>
              <dl className="flex flex-col divide-y divide-divider text-sm">
                <BreakdownRow label="Impressão" value={daysText(result.printDays)} />
                <BreakdownRow label="Fila" value={daysText(Math.ceil(params.queueDays))} />
                <BreakdownRow
                  label="Acabamento"
                  value={daysText(Math.ceil(params.finishingDays))}
                />
                <BreakdownRow label="Envio" value={daysText(Math.ceil(params.shippingDays))} />
                <BreakdownRow label="Total" value={daysText(result.businessDays)} strong />
              </dl>
              <p className="text-xs text-muted">
                Considera {params.failRatePct}% de falha, {params.printers}{' '}
                {params.printers === 1 ? 'impressora' : 'impressoras'} × {params.hoursPerDay} h/dia
                e pula sábados e domingos (feriados não entram).
              </p>
              <Button variant="secondary" size="lg" onClick={() => void copy()} className="w-full">
                <Icon name={copied ? 'check' : 'copy'} size={18} />
                {copied ? 'Texto copiado' : 'Copiar texto para o cliente'}
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 rounded-xl border-[1.5px] border-dashed border-dash px-4 py-8 text-center">
              <span className="flex size-11 items-center justify-center rounded-full bg-mint-soft text-link">
                <Icon name="calculator" size={22} />
              </span>
              <p className="text-sm text-muted">
                {missingOrder
                  ? 'Informe as peças e o tempo por peça para ver o prazo.'
                  : 'Confira os parâmetros: impressoras e horas por dia precisam ser maiores que zero.'}
              </p>
            </div>
          )}
        </Card>
      </div>
    </PageBody>
  )
}

function BreakdownRow({
  label,
  value,
  strong,
}: {
  label: string
  value: string
  strong?: boolean
}) {
  return (
    <div className={`flex justify-between gap-3 py-2 ${strong ? 'font-semibold text-ink' : ''}`}>
      <dt className={strong ? '' : 'text-muted'}>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}
