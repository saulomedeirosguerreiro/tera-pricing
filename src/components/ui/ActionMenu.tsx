import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { useIsTablet } from '../../lib/useBreakpoint'
import { Sheet } from './Sheet'

export type ActionItem = {
  label: string
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
  /** Ação que não vale para esta linha: some do menu. */
  hidden?: boolean
}

type ActionMenuProps = {
  /** Nome acessível do botão, com o alvo: "Mais ações de Fornecedor X". */
  label: string
  items: ActionItem[]
  className?: string
}

const ITEM_HEIGHT = 40
const MENU_WIDTH = 224

/**
 * Menu "⋯" com as ações secundárias de uma linha. No desktop abre ao lado do botão (posição
 * fixa, para não ser cortado por cards com overflow); no celular abre como painel de baixo.
 */
export function ActionMenu({ label, items, className = '' }: ActionMenuProps) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<CSSProperties>({})
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const popover = useIsTablet()
  const visible = items.filter((item) => !item.hidden)

  function close(refocus = true) {
    setOpen(false)
    if (refocus) buttonRef.current?.focus()
  }

  function select(item: ActionItem) {
    close()
    item.onSelect()
  }

  useLayoutEffect(() => {
    if (!open || !popover || !buttonRef.current) return
    const rect = buttonRef.current.getBoundingClientRect()
    const height = visible.length * ITEM_HEIGHT + 12
    const below = window.innerHeight - rect.bottom
    const right = Math.max(8, window.innerWidth - rect.right)
    setPosition(
      below < height + 8 && rect.top > height + 8
        ? { right, bottom: window.innerHeight - rect.top + 4 }
        : { right, top: rect.bottom + 4 },
    )
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus()
  }, [open, popover, visible.length])

  useEffect(() => {
    if (!open || !popover) return
    function onPointer(event: MouseEvent) {
      const target = event.target as Node
      if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) {
        setOpen(false)
      }
    }
    const dismiss = () => setOpen(false)
    document.addEventListener('mousedown', onPointer)
    window.addEventListener('resize', dismiss)
    window.addEventListener('scroll', dismiss, true)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      window.removeEventListener('resize', dismiss)
      window.removeEventListener('scroll', dismiss, true)
    }
  }, [open, popover])

  function onMenuKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const buttons = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ??
        [],
    )
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'Escape') {
      event.stopPropagation()
      close()
    } else if (event.key === 'Tab') {
      setOpen(false)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      buttons[(index + step + buttons.length) % buttons.length]?.focus()
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      buttons[event.key === 'Home' ? 0 : buttons.length - 1]?.focus()
    }
  }

  if (visible.length === 0) return null

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={`inline-flex size-9 shrink-0 items-center justify-center rounded-[9px] text-label hover:bg-divider hover:text-ink focus-visible:outline-2 focus-visible:outline-mint-dark aria-expanded:bg-divider max-lg:size-11 ${className}`}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {popover ? (
        open ? (
          <div
            ref={menuRef}
            role="menu"
            aria-label={label}
            onKeyDown={onMenuKeyDown}
            style={{ ...position, width: MENU_WIDTH }}
            className="fixed z-40 flex flex-col rounded-xl border border-line-soft bg-white p-1.5 shadow-float"
          >
            {visible.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => select(item)}
                className={`flex h-10 items-center rounded-lg px-2.5 text-left text-sm hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none disabled:opacity-50 ${item.danger ? 'font-semibold text-danger' : 'text-ink'}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null
      ) : (
        <Sheet open={open} onClose={() => close(false)} title={label} placement="center" fit>
          <div role="menu" aria-label={label} className="flex flex-col">
            {visible.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => select(item)}
                className={`flex min-h-12 items-center border-b border-divider px-1 text-left text-base last:border-b-0 disabled:opacity-50 ${item.danger ? 'font-semibold text-danger' : 'text-ink'}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </>
  )
}
