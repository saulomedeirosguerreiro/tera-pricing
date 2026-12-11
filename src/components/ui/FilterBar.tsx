import { useState, type ReactNode } from 'react'
import { useIsDesktop } from '../../lib/useBreakpoint'
import { Button } from '../Button'
import { Icon } from '../icons'
import { AnimatedChip, AnimatedList } from '../motion/AnimatedList'
import { Sheet } from './Sheet'

export type FilterChip = { label: string; onRemove: () => void }

type FilterBarProps = {
  search: { label: string; placeholder: string; value: string; onChange: (value: string) => void }
  /** O filtro mais usado da tela: fica sempre à vista, também no celular. */
  primary?: ReactNode
  /** Filtros diferentes do padrão, como etiquetas removíveis (só no celular). */
  chips?: FilterChip[]
  /** O que fica ao lado das etiquetas: "7 contas". */
  summary?: ReactNode
  /** No celular, o rótulo do botão que fecha o painel: "Ver 7 contas". */
  applyLabel?: string
  /** Os demais filtros. No celular vão para o painel "Filtros". */
  children?: ReactNode
}

/**
 * Barra de filtros das listas. No desktop tudo fica em linha. No celular só a busca e o filtro
 * principal ficam à vista, para a lista começar acima da dobra; o resto abre num painel.
 */
export function FilterBar({
  search,
  primary,
  chips = [],
  summary,
  applyLabel = 'Ver resultados',
  children,
}: FilterBarProps) {
  const desktop = useIsDesktop()
  const [open, setOpen] = useState(false)

  const searchField = (
    <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-[13px] font-medium text-label lg:min-w-[200px]">
      <span className="max-lg:sr-only">{search.label}</span>
      <span className="relative block">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
          <Icon name="search" size={16} />
        </span>
        <input
          type="search"
          value={search.value}
          onChange={(event) => search.onChange(event.target.value)}
          placeholder={search.placeholder}
          className="h-11 w-full rounded-[9px] border border-line bg-white pr-3 pl-9 text-base font-normal text-ink placeholder:text-[#8a93a5] focus:border-mint-dark focus:ring-2 focus:ring-mint/35 focus:outline-none lg:h-10 lg:text-sm"
        />
      </span>
    </label>
  )

  if (desktop) {
    return (
      <div className="flex flex-row flex-wrap items-end gap-3">
        {primary}
        {children}
        {searchField}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end gap-2">
        {searchField}
        {children ? (
          <Button variant="secondary" className="h-11" onClick={() => setOpen(true)}>
            <Icon name="filter" size={16} />
            Filtros
            {chips.length > 0 ? (
              <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-semibold text-white">
                {chips.length}
              </span>
            ) : null}
          </Button>
        ) : null}
      </div>
      {primary}
      {chips.length > 0 || summary ? (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <AnimatedList mode="popLayout">
            {chips.map((chip) => (
              <AnimatedChip
                as="button"
                key={chip.label}
                type="button"
                onClick={chip.onRemove}
                aria-label={`Remover filtro ${chip.label}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white pr-2.5 pl-3 font-medium text-ink"
              >
                {chip.label}
                <Icon name="close" size={14} />
              </AnimatedChip>
            ))}
          </AnimatedList>
          {summary ? <span className="text-muted">{summary}</span> : null}
        </div>
      ) : null}
      {children ? (
        <Sheet
          open={open}
          onClose={() => setOpen(false)}
          title="Filtros"
          placement="center"
          fit
          footer={
            <Button className="h-12 w-full" onClick={() => setOpen(false)}>
              {applyLabel}
            </Button>
          }
        >
          <div className="flex flex-col gap-4">{children}</div>
        </Sheet>
      ) : null}
    </div>
  )
}
