import { SelectField, TextField } from '../../../components/TextField'
import type { Seller } from '../../../lib/api/sellers'
import { COMMISSION_MAX, COMMISSION_MIN } from '../../../lib/quotes/commission'

type SellerFieldProps = {
  sellers: Seller[]
  sellerId: string | null
  commissionRate: number | null
  /** % quando o vendedor não tem o seu (organizations.default_commission_rate). */
  defaultRate: number
  /** Troca de vendedor: o % vai junto (o padrão do vendedor ao escolher, null ao remover). */
  onChange: (sellerId: string | null, commissionRate: number | null) => void
  commissionError?: string
  className?: string
}

/**
 * "Vendedor responsável" (sempre opcional) + "Comissão (%)" quando há vendedor. Sem vendedor não
 * há comissão nem validação nenhuma.
 */
export function SellerField({
  sellers,
  sellerId,
  commissionRate,
  defaultRate,
  onChange,
  commissionError,
  className = '',
}: SellerFieldProps) {
  const known = sellerId == null || sellers.some((s) => s.id === sellerId)
  return (
    <div className={`grid gap-4 sm:grid-cols-[minmax(0,1fr)_140px] ${className}`}>
      <SelectField
        label="Vendedor responsável"
        value={sellerId ?? ''}
        onChange={(e) => {
          const next = e.target.value || null
          if (next === sellerId) return
          // Cada vendedor tem o seu % padrão; trocar de vendedor traz o % dele.
          const chosen = sellers.find((s) => s.id === next)
          onChange(next, next ? (chosen?.default_commission_rate ?? defaultRate) : null)
        }}
        className={`max-sm:text-base ${sellerId ? '' : 'text-muted'}`}
        wrapperClassName={sellerId ? '' : 'sm:col-span-2'}
      >
        <option value="">Selecione um vendedor</option>
        {sellers.map((seller) => (
          <option key={seller.id} value={seller.id}>
            {seller.name}
          </option>
        ))}
        {known ? null : <option value={sellerId ?? ''}>Vendedor removido</option>}
      </SelectField>
      {sellerId ? (
        <TextField
          label="Comissão (%)"
          type="number"
          inputMode="decimal"
          step="0.5"
          min={COMMISSION_MIN}
          max={COMMISSION_MAX}
          value={commissionRate ?? ''}
          onChange={(e) =>
            onChange(sellerId, e.target.value === '' ? null : Number(e.target.value))
          }
          error={commissionError}
          hint={commissionError ? undefined : `De ${COMMISSION_MIN}% a ${COMMISSION_MAX}%`}
          className="max-sm:text-base"
        />
      ) : null}
    </div>
  )
}
