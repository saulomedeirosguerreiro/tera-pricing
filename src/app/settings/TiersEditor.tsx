import * as m from 'motion/react-m'
import { useId, useState } from 'react'
import { Icon } from '../../components/icons'
import { AnimatedChip, AnimatedList } from '../../components/motion/AnimatedList'
import { enterTransition } from '../../lib/motion/tokens'
import { tiers as parseTiers } from '../../lib/calc/tiers'

type TiersEditorProps = {
  /** Mesmo formato texto de organizations.quantity_tiers ("1, 10, 25"). */
  value: string
  onChange: (value: string) => void
  error?: string
}

/** Faixas de quantidade da tabela B2B como pills removíveis, serializadas em texto. */
export function TiersEditor({ value, onChange, error }: TiersEditorProps) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const labelId = useId()
  const list = parseTiers(value)

  function commit(next: number[]) {
    const sorted = [...new Set(next)].sort((a, b) => a - b)
    onChange(sorted.join(', '))
  }

  function addDraft() {
    const quantity = parseInt(draft, 10)
    if (quantity > 0) commit([...list, quantity])
    setDraft('')
    setAdding(false)
  }

  return (
    <div role="group" aria-labelledby={labelId}>
      <p id={labelId} className="mb-2 text-[13px] font-medium text-label">
        Faixas de quantidade da tabela B2B
      </p>
      <ul className="flex flex-wrap items-center gap-2">
        <AnimatedList mode="popLayout">
          {list.map((quantity) => (
            <AnimatedChip
              key={quantity}
              className="flex h-[34px] items-center gap-1.5 rounded-full bg-divider pr-1.5 pl-3 text-[13px] font-semibold text-ink"
            >
              {quantity} un
              <button
                type="button"
                aria-label={`Remover faixa de ${quantity} un`}
                onClick={() => commit(list.filter((q) => q !== quantity))}
                className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-white hover:text-ink focus-visible:outline-2 focus-visible:outline-mint-dark"
              >
                <Icon name="close" size={13} strokeWidth={2.2} />
              </button>
            </AnimatedChip>
          ))}
        </AnimatedList>
        <m.li layout transition={enterTransition}>
          {adding ? (
            <input
              autoFocus
              type="number"
              min={1}
              inputMode="numeric"
              aria-label="Nova faixa de quantidade"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={addDraft}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addDraft()
                }
                if (e.key === 'Escape') {
                  setDraft('')
                  setAdding(false)
                }
              }}
              className="h-[34px] w-24 rounded-full border border-line px-3 text-base text-ink outline-none focus:border-mint-dark sm:text-[13px]"
            />
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="h-[34px] rounded-full border-[1.5px] border-dashed border-dash px-3 text-[13px] text-ink-2 hover:border-ink-3 focus-visible:outline-2 focus-visible:outline-mint-dark"
            >
              + faixa
            </button>
          )}
        </m.li>
      </ul>
      {error ? <p className="mt-1.5 text-xs text-bad">{error}</p> : null}
    </div>
  )
}
