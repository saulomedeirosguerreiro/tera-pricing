import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

type Tab<T extends string> = { value: T; label: string }

/** Abas com sublinhado menta (padrão Configurações). Setas ←/→ trocam de aba. */
export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
  idPrefix,
}: {
  label: string
  tabs: Tab<T>[]
  value: T
  onChange: (value: T) => void
  idPrefix: string
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  function onKeyDown(event: KeyboardEvent, index: number) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    const step = event.key === 'ArrowRight' ? 1 : -1
    const next = (index + step + tabs.length) % tabs.length
    onChange(tabs[next].value)
    refs.current[next]?.focus()
  }
  // Em telas estreitas as abas rolam de lado: a sombra na borda avisa que há mais.
  const listRef = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: false, end: false })
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const measure = () => {
      const start = list.scrollLeft > 4
      const end = list.scrollLeft + list.clientWidth < list.scrollWidth - 4
      setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }))
    }
    measure()
    list.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      list.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [tabs.length])
  useEffect(() => {
    const active = refs.current[tabs.findIndex((tab) => tab.value === value)]
    if (typeof active?.scrollIntoView === 'function') {
      active.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [value, tabs])
  const fade = 'pointer-events-none absolute inset-y-0 z-10 w-8 from-ice to-transparent'
  return (
    <div className="relative">
      {edges.start ? (
        <span aria-hidden="true" className={`${fade} left-0 bg-gradient-to-r`} />
      ) : null}
      {edges.end ? (
        <span aria-hidden="true" className={`${fade} right-0 bg-gradient-to-l`} />
      ) : null}
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        className="no-scrollbar flex gap-6 overflow-x-auto border-b border-line-soft"
      >
        {tabs.map((tab, index) => {
          const active = tab.value === value
          return (
            <button
              key={tab.value}
              ref={(el) => {
                refs.current[index] = el
              }}
              type="button"
              role="tab"
              id={`${idPrefix}-tab-${tab.value}`}
              aria-selected={active}
              aria-controls={`${idPrefix}-panel-${tab.value}`}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(tab.value)}
              onKeyDown={(e) => onKeyDown(e, index)}
              className={`h-11 shrink-0 whitespace-nowrap text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-mint-dark ${active ? 'font-semibold text-ink shadow-[inset_0_-2px_0_#12a57c]' : 'text-muted hover:text-ink'}`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
