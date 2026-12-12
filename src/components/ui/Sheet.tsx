import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from '../icons'

type SheetProps = {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  /** "side": painel à direita no desktop; "center": modal central. No mobile vira bottom sheet. */
  placement?: 'side' | 'center'
  wide?: boolean
  /** "center": altura do conteúdo em vez de esticar até o máximo. */
  fit?: boolean
  /** false: painel sem saída (bloqueio) — sem X, sem Esc e sem fechar clicando fora. */
  dismissible?: boolean
  /** "strong": fundo mais escuro e desfocado, para o painel que barra o app. */
  backdrop?: 'soft' | 'strong'
}

/**
 * Painel modal baseado em <dialog> nativo: foco preso, Esc fecha, fundo escurecido fecha ao
 * tocar. No mobile aparece como bottom sheet com alça; no desktop, à direita ou centralizado.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  placement = 'side',
  wide = false,
  fit = false,
  dismissible = true,
  backdrop = 'soft',
}: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close()
      else dialog.removeAttribute('open')
    }
  }, [open])

  const desktop =
    placement === 'center'
      ? `sm:m-auto ${fit ? 'sm:h-fit' : 'sm:h-auto'} sm:max-h-[90vh] sm:rounded-[20px] ${wide ? 'sm:w-[min(920px,94vw)]' : 'sm:w-[min(560px,94vw)]'}`
      : `sm:ml-auto sm:mr-0 sm:mt-0 sm:mb-0 sm:h-full sm:max-h-full sm:rounded-none sm:rounded-l-[20px] ${wide ? 'sm:w-[min(760px,96vw)]' : 'sm:w-[min(480px,96vw)]'}`

  return (
    <dialog
      ref={ref}
      aria-label={title}
      // React bubbles close/cancel from a Sheet nested inside this one (e.g. a photo viewer):
      // only this dialog's own events close it.
      onClose={(e) => {
        if (e.target === e.currentTarget && dismissible) onClose()
      }}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        if (dismissible) onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current && dismissible) onClose()
      }}
      className={`mt-auto mb-0 flex max-h-[92vh] w-full max-w-none flex-col overflow-hidden rounded-t-3xl bg-white p-0 text-ink open:flex [&:not([open])]:hidden ${backdrop === 'strong' ? 'backdrop:bg-ink/75 backdrop:backdrop-blur-[3px]' : 'backdrop:bg-ink/45'} ${desktop}`}
    >
      <div
        className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden"
        aria-hidden="true"
      />
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-divider px-4 py-3 sm:px-6 sm:py-4">
        <h2 className="text-[17px] font-bold">{title}</h2>
        {dismissible ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-divider hover:text-ink focus-visible:outline-2 focus-visible:outline-mint-dark"
          >
            <Icon name="close" size={20} />
          </button>
        ) : null}
      </header>
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
        {children}
      </div>
      {footer ? (
        <footer className="shrink-0 border-t border-line-soft bg-white px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          {footer}
        </footer>
      ) : null}
    </dialog>
  )
}
