import { useState } from 'react'
import { useWatch, type Control } from 'react-hook-form'
import { TextField } from '../../components/TextField'
import { materialSummary, simQuantity } from '../../lib/quotes/materials'
import type { ProductInput } from '../../lib/validation/products'
import { MaterialsPanel } from '../quotes/form/MaterialsPanel'
import { MOBILE_INPUT } from './formShared'

const DRAFT = 'draft'

/** Campo vazio ou inválido conta como 0 g (o formulário ainda não validou). */
const grams = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0

/**
 * Materiais para produção no cadastro do produto: lê os filamentos ao vivo do formulário (vale
 * para produto novo e para a edição antes de salvar) e simula o consumo para N peças.
 */
export function ProductMaterials({ control }: { control: Control<ProductInput> }) {
  const filaments = useWatch({ control, name: 'filaments' })
  const [raw, setRaw] = useState('1')
  const quantity = simQuantity(raw)

  const summary = materialSummary(
    [{ product_id: DRAFT, quantity }],
    (filaments ?? []).map((f) => ({
      product_id: DRAFT,
      color_hex: f.color_hex ?? '',
      model_grams: grams(f.model_grams),
      support_grams: grams(f.support_grams),
      purge_grams: grams(f.purge_grams),
      tower_grams: grams(f.tower_grams),
    })),
  )

  return (
    <MaterialsPanel
      summary={summary}
      showMissing={false}
      emptyText="Preencha as gramas dos filamentos para ver o consumo."
    >
      <div className="mb-4 max-w-[220px]">
        <TextField
          id="materials-sim-quantity"
          label="Quantidade para simular"
          type="number"
          min={1}
          step={1}
          inputMode="numeric"
          className={MOBILE_INPUT}
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          onBlur={() => setRaw(String(quantity))}
        />
      </div>
    </MaterialsPanel>
  )
}
