import type { OperationProfile } from '../api/operationProfiles'
import type { ProductWithFilaments } from '../api/products'
import type { CalcProduct, CalcProfile, CalcQuoteResult } from '../calc'

/** `slice_time_minutes`/`prep_time_minutes` são colunas GENERATED que o gerador de tipos marca
 * como anuláveis; o `?? 0` é só rede de segurança de tipo, não um caso esperado em runtime. */
export function toCalcProduct(product: ProductWithFilaments): CalcProduct {
  return {
    units_in_slice: product.units_in_slice,
    max_per_plate: product.max_per_plate,
    slice_time_minutes: product.slice_time_minutes ?? 0,
    prep_time_minutes: product.prep_time_minutes ?? 0,
    color_changes: product.color_changes,
    post_processing_min: product.post_processing_min,
    packaging_cost: product.packaging_cost,
    filaments: product.filaments.map((f) => ({
      model_grams: f.model_grams,
      support_grams: f.support_grams,
      purge_grams: f.purge_grams,
      tower_grams: f.tower_grams,
      price_per_kg: f.price_per_kg,
    })),
  }
}

/** O tipo gerado alarga `price_mode`/`tax_on_top` (CHECK no Postgres) para `string`; aqui voltam
 * à união que o CalcProfile espera. */
export function toCalcProfile(profile: OperationProfile): CalcProfile {
  return {
    filament_price_kg: profile.filament_price_kg,
    kwh_price: profile.kwh_price,
    printer_watts: profile.printer_watts,
    printer_price: profile.printer_price,
    printer_life_hours: profile.printer_life_hours,
    maintenance_hour: profile.maintenance_hour,
    swap_seconds: profile.swap_seconds,
    machines: profile.machines,
    hours_per_day: profile.hours_per_day,
    labor_rate_hour: profile.labor_rate_hour,
    plate_setup_min: profile.plate_setup_min,
    order_setup_min: profile.order_setup_min,
    fail_rate_pct: profile.fail_rate_pct,
    price_mode: profile.price_mode === 'margin' ? 'margin' : 'cascade',
    guard_pct: profile.guard_pct,
    profit_pct: profile.profit_pct,
    tax_on_top: profile.tax_on_top === 'yes' ? 'yes' : 'no',
    margin_pct: profile.margin_pct,
    tax_pct: profile.tax_pct,
    fees_pct: profile.fees_pct,
    commission_pct: profile.commission_pct,
    round_step: profile.round_step,
    reseller_markup: profile.reseller_markup,
  }
}

type PartKey = keyof CalcQuoteResult['parts']

const PART_GROUPS: { label: string; color: string; keys: PartKey[] }[] = [
  { label: 'Filamento', color: '#0a1633', keys: ['material', 'waste'] },
  { label: 'Energia + máquina', color: '#4a5a85', keys: ['energy', 'machine'] },
  { label: 'Mão de obra', color: '#8e9ab8', keys: ['labor'] },
  { label: 'Embalagem + falhas', color: '#c7cfdf', keys: ['packaging', 'failure'] },
  { label: 'Impostos e taxas', color: '#e8913a', keys: ['taxes'] },
  { label: 'Garantia', color: '#b4531a', keys: ['guard'] },
  { label: 'Lucro', color: '#2ee6b0', keys: ['profit'] },
]

export type PartSegment = { label: string; color: string; value: number; fraction: number }

/** Agrupa result.parts nos segmentos do artefato; descarta o que arredonda para R$ 0,00. */
export function buildPartSegments(parts: CalcQuoteResult['parts']): PartSegment[] {
  const groups = PART_GROUPS.map((group) => ({
    label: group.label,
    color: group.color,
    value: group.keys.reduce((sum, key) => sum + parts[key], 0),
  })).filter((group) => Math.abs(group.value) >= 0.005)
  const total = groups.reduce((sum, group) => sum + Math.max(0, group.value), 0) || 1
  return groups.map((group) => ({ ...group, fraction: Math.max(0, group.value) / total }))
}
