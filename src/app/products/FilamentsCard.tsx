import { useState, type ReactNode } from 'react'
import {
  useFieldArray,
  useWatch,
  type Control,
  type FieldErrors,
  type Path,
  type UseFormRegister,
  type UseFormSetValue,
} from 'react-hook-form'
import { Button } from '../../components/Button'
import { Icon } from '../../components/icons'
import { inputClass } from '../../components/TextField'
import { Card, CardHeader } from '../../components/ui/Card'
import type { ProductInput } from '../../lib/validation/products'
import { asNullableNumber, emptyFilament, MOBILE_INPUT } from './formShared'

const ROW_GRID =
  'grid grid-cols-2 gap-3 lg:grid-cols-[1.5fr_repeat(4,minmax(0,1fr))_1fr_36px] lg:items-center'
const CELL_INPUT = `${inputClass} ${MOBILE_INPUT} h-11 lg:h-9 lg:text-right`
const COLUMNS = ['Cor', 'Modelo (g)', 'Suporte (g)', 'Purga (g)', 'Torre (g)', 'R$/kg']

type RowErrors = NonNullable<FieldErrors<ProductInput>['filaments']>[number]

const ROW_FIELDS = [
  'color_hex',
  'model_grams',
  'support_grams',
  'purge_grams',
  'tower_grams',
  'price_per_kg',
] as const

function firstRowMessage(rowErrors: RowErrors | undefined): string | undefined {
  if (!rowErrors) return undefined
  for (const field of ROW_FIELDS) {
    const message = rowErrors[field]?.message
    if (message) return message
  }
  return undefined
}

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/

function ColorCell({
  control,
  register,
  setValue,
  index,
}: {
  control: Control<ProductInput>
  register: UseFormRegister<ProductInput>
  setValue: UseFormSetValue<ProductInput>
  index: number
}) {
  const hex = useWatch({ control, name: `filaments.${index}.color_hex` })
  const [prevHex, setPrevHex] = useState(hex)
  const [draft, setDraft] = useState(hex)
  if (hex !== prevHex) {
    setPrevHex(hex)
    setDraft(hex)
  }

  function commit(value: string, revertIfInvalid: boolean) {
    const normalized = (value.startsWith('#') ? value : `#${value}`).toUpperCase()
    if (HEX_COLOR_RE.test(normalized)) {
      setValue(`filaments.${index}.color_hex`, normalized, {
        shouldValidate: true,
        shouldDirty: true,
      })
    } else if (revertIfInvalid) {
      setDraft(hex)
    }
  }

  return (
    <div className="col-span-2 flex items-center gap-2 lg:col-span-1">
      <input
        type="text"
        aria-label={`Cor do filamento ${index + 1} (hexadecimal)`}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value)
          commit(e.target.value, false)
        }}
        onBlur={(e) => commit(e.target.value, true)}
        maxLength={7}
        placeholder="#RRGGBB"
        className="h-11 w-24 rounded-lg border border-line bg-white px-2 font-mono text-[13px] text-ink uppercase outline-none transition focus:border-mint-dark focus:ring-[3px] focus:ring-mint/35 lg:h-7 lg:w-20 lg:text-xs"
      />
      <input
        type="color"
        aria-label={`Cor do filamento ${index + 1}`}
        className="h-11 w-11 shrink-0 cursor-pointer rounded-lg border border-line bg-white p-1 lg:h-7 lg:w-7 lg:p-0"
        {...register(`filaments.${index}.color_hex`)}
      />
    </div>
  )
}

function FilamentsTotal({ control }: { control: Control<ProductInput> }) {
  const filaments = useWatch({ control, name: 'filaments' })
  const total = (filaments ?? []).reduce(
    (sum, f) =>
      sum +
      (Number(f?.model_grams) || 0) +
      (Number(f?.support_grams) || 0) +
      (Number(f?.purge_grams) || 0) +
      (Number(f?.tower_grams) || 0),
    0,
  )
  return (
    <div className="mt-3 flex items-center justify-between rounded-[9px] bg-subtle px-3 py-2 text-sm font-semibold text-ink">
      <span>Total de filamento</span>
      <span>
        {total.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} g
      </span>
    </div>
  )
}

function formatGrams(value: number): string {
  return Number.isFinite(value) ? value.toFixed(2) : '0.00'
}

function parseGrams(value: string): number | null {
  const normalized = value.trim().replace(',', '.')
  if (normalized === '') return 0
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

/** Sempre mostra 2 casas decimais (3,45, não 3,4), aceitando vírgula ou ponto ao digitar. */
function GramsCell({
  control,
  setValue,
  name,
  highlight,
}: {
  control: Control<ProductInput>
  setValue: UseFormSetValue<ProductInput>
  name: Path<ProductInput>
  highlight?: boolean
}) {
  const raw = (useWatch({ control, name }) as number | undefined) ?? 0
  const [prevRaw, setPrevRaw] = useState(raw)
  const [draft, setDraft] = useState(() => formatGrams(raw))
  if (raw !== prevRaw) {
    setPrevRaw(raw)
    setDraft(formatGrams(raw))
  }

  return (
    <input
      type="text"
      inputMode="decimal"
      className={`${CELL_INPUT} ${highlight ? 'bg-warn/10' : ''}`}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value)
        const parsed = parseGrams(e.target.value)
        if (parsed != null) setValue(name, parsed, { shouldValidate: true, shouldDirty: true })
      }}
      onBlur={() => setDraft(formatGrams(raw))}
    />
  )
}

function NumberCell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-[13px] font-medium text-label">
      <span className="lg:sr-only">{label}</span>
      {children}
    </label>
  )
}

/** Tabela editável de filamentos (gramas do fatiador); no mobile cada cor vira um bloco. */
export function FilamentsCard({
  control,
  register,
  setValue,
  errors,
}: {
  control: Control<ProductInput>
  register: UseFormRegister<ProductInput>
  setValue: UseFormSetValue<ProductInput>
  errors: FieldErrors<ProductInput>
}) {
  const { fields, append, remove } = useFieldArray({ control, name: 'filaments' })
  return (
    <Card className="p-[22px]">
      <CardHeader
        title="Filamentos"
        subtitle="Copie a linha de gramas de cada filamento em “Resultado do fatiamento”, para 1 peça. Purga e torre são o desperdício de troca de cor dessa peça."
        action={
          <Button variant="secondary" size="sm" onClick={() => append(emptyFilament)}>
            <Icon name="plus" size={14} strokeWidth={2.2} />
            Adicionar cor
          </Button>
        }
      />
      <div role="group" aria-label="Filamentos do produto">
        <div
          aria-hidden="true"
          className={`${ROW_GRID} mb-2 hidden text-xs font-semibold text-muted lg:grid [&>span:not(:first-child)]:text-right`}
        >
          {COLUMNS.map((column) => (
            <span key={column}>{column}</span>
          ))}
          <span />
        </div>
        {fields.map((field, index) => {
          const rowMessage = firstRowMessage(errors.filaments?.[index])
          return (
            <div key={field.id} className="border-t border-divider py-3 first:border-t-0 lg:py-2.5">
              <div className={ROW_GRID}>
                <ColorCell
                  control={control}
                  register={register}
                  setValue={setValue}
                  index={index}
                />
                <NumberCell label="Modelo (g)">
                  <GramsCell
                    control={control}
                    setValue={setValue}
                    name={`filaments.${index}.model_grams`}
                  />
                </NumberCell>
                <NumberCell label="Suporte (g)">
                  <GramsCell
                    control={control}
                    setValue={setValue}
                    name={`filaments.${index}.support_grams`}
                  />
                </NumberCell>
                <NumberCell label="Purga (g)">
                  <GramsCell
                    control={control}
                    setValue={setValue}
                    name={`filaments.${index}.purge_grams`}
                    highlight
                  />
                </NumberCell>
                <NumberCell label="Torre (g)">
                  <GramsCell
                    control={control}
                    setValue={setValue}
                    name={`filaments.${index}.tower_grams`}
                    highlight
                  />
                </NumberCell>
                <NumberCell label="R$/kg">
                  <input
                    className={CELL_INPUT}
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    placeholder="padrão"
                    {...register(`filaments.${index}.price_per_kg`, {
                      setValueAs: asNullableNumber,
                    })}
                  />
                </NumberCell>
                <button
                  type="button"
                  onClick={() => remove(index)}
                  className="flex h-11 w-11 items-center justify-center justify-self-end rounded-lg text-muted transition-colors hover:bg-divider hover:text-bad focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-mint-dark lg:h-9 lg:w-9"
                >
                  <Icon name="close" size={15} strokeWidth={2} />
                  <span className="sr-only">Remover filamento {index + 1}</span>
                </button>
              </div>
              {rowMessage ? <p className="mt-1 text-xs text-bad">{rowMessage}</p> : null}
            </div>
          )
        })}
      </div>
      <FilamentsTotal control={control} />
      {errors.filaments?.message ? (
        <p className="mt-2 text-xs text-bad">{errors.filaments.message}</p>
      ) : null}
      <p className="mt-2 text-xs text-muted">
        R$/kg vazio usa o preço padrão do modelo de operação.
      </p>
    </Card>
  )
}
