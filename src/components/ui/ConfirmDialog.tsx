import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Button } from '../Button'

export type ConfirmOptions = {
  /** A pergunta, com o nome do que será afetado: "Excluir a conta de Fornecedor X?". */
  title: string
  /** A consequência, em uma ou duas frases. */
  body?: string
  /** O verbo da ação: "Excluir conta". */
  confirmLabel?: string
  cancelLabel?: string
  /** Ação que não dá para desfazer: botão vermelho e foco inicial em cancelar. */
  danger?: boolean
}

export type NotifyOptions = { title: string; body?: string; closeLabel?: string }

type ConfirmApi = {
  confirm: (options: ConfirmOptions) => Promise<boolean>
  notify: (options: NotifyOptions) => Promise<void>
}

function plain(title: string, body?: string) {
  return body ? `${title}\n\n${body}` : title
}

// Sem o provider (um componente renderizado sozinho num teste), cai no diálogo do navegador.
const nativeApi: ConfirmApi = {
  confirm: (options) => Promise.resolve(window.confirm(plain(options.title, options.body))),
  notify: (options) => {
    window.alert(plain(options.title, options.body))
    return Promise.resolve()
  },
}

const ConfirmContext = createContext<ConfirmApi>(nativeApi)

type Pending =
  | { kind: 'confirm'; options: ConfirmOptions; resolve: (ok: boolean) => void }
  | { kind: 'notify'; options: NotifyOptions; resolve: (ok: boolean) => void }

/** Diálogo de confirmação do app, no lugar de window.confirm e window.alert. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null)
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const bodyId = useId()

  const api = useMemo<ConfirmApi>(
    () => ({
      confirm: (options) =>
        new Promise<boolean>((resolve) => setPending({ kind: 'confirm', options, resolve })),
      notify: (options) =>
        new Promise<void>((resolve) =>
          setPending({ kind: 'notify', options, resolve: () => resolve() }),
        ),
    }),
    [],
  )

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (pending && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    } else if (!pending && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close()
      else dialog.removeAttribute('open')
    }
  }, [pending])

  const settle = useCallback(
    (ok: boolean) => {
      pending?.resolve(ok)
      setPending(null)
    },
    [pending],
  )

  const options = pending?.options
  const isConfirm = pending?.kind === 'confirm'
  const danger = isConfirm && pending.options.danger === true

  return (
    <ConfirmContext.Provider value={api}>
      {children}
      <dialog
        ref={ref}
        role="alertdialog"
        aria-labelledby={titleId}
        aria-describedby={options?.body ? bodyId : undefined}
        onCancel={(event) => {
          event.preventDefault()
          settle(false)
        }}
        onClick={(event) => {
          if (event.target === ref.current) settle(false)
        }}
        className="m-auto w-[min(440px,calc(100vw-2rem))] rounded-[20px] bg-white p-0 text-ink shadow-float backdrop:bg-ink/45 open:block [&:not([open])]:hidden"
      >
        {pending && options ? (
          <div className="flex flex-col gap-2.5 p-5 sm:p-6">
            <h2 id={titleId} className="font-display text-lg leading-snug font-bold text-balance">
              {options.title}
            </h2>
            {options.body ? (
              <p id={bodyId} className="text-sm text-label">
                {options.body}
              </p>
            ) : null}
            <div className="mt-3 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              {isConfirm ? (
                <>
                  <Button
                    variant="secondary"
                    className="max-sm:h-12"
                    autoFocus={danger}
                    onClick={() => settle(false)}
                  >
                    {pending.options.cancelLabel ?? 'Cancelar'}
                  </Button>
                  <Button
                    className={`max-sm:h-12 ${danger ? 'bg-danger hover:bg-[#962424]' : ''}`}
                    autoFocus={!danger}
                    onClick={() => settle(true)}
                  >
                    {pending.options.confirmLabel ?? 'Confirmar'}
                  </Button>
                </>
              ) : (
                <Button className="max-sm:h-12" autoFocus onClick={() => settle(true)}>
                  {pending.options.closeLabel ?? 'Entendi'}
                </Button>
              )}
            </div>
          </div>
        ) : null}
      </dialog>
    </ConfirmContext.Provider>
  )
}

/** `if (!(await confirm({ title, body, confirmLabel, danger }))) return` */
export function useConfirm() {
  return useContext(ConfirmContext).confirm
}

/** Aviso de uma coisa que já aconteceu e que a pessoa precisa saber. */
export function useNotify() {
  return useContext(ConfirmContext).notify
}
