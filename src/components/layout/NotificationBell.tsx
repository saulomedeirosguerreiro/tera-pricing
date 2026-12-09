import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import type { AppNotification } from '../../lib/api/notifications'
import { notificationTime, unreadLabel } from '../../lib/notifications/time'
import { useNotifications } from '../../lib/notifications/useNotifications'
import { Icon } from '../icons'
import { Sheet } from '../ui/Sheet'

function bellLabel(unread: number): string {
  if (unread === 0) return 'Notificações'
  return `Notificações, ${unread} não ${unread === 1 ? 'lida' : 'lidas'}`
}

/** Bolinha com o número de não lidas, presa ao canto do ícone. */
export function UnreadBadge({ count, className = '' }: { count: number; className?: string }) {
  if (count === 0) return null
  return (
    <span
      aria-hidden="true"
      className={`absolute flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-bad px-1 text-[11px] leading-none font-bold text-white ring-2 ring-white ${className}`}
    >
      {unreadLabel(count)}
    </span>
  )
}

function NotificationItem({
  notification,
  onOpen,
}: {
  notification: AppNotification
  onOpen: (notification: AppNotification) => void
}) {
  const unread = notification.read_at == null
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(notification)}
        className={`flex w-full gap-3 rounded-xl px-3 py-3 text-left hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-mint-dark ${unread ? 'bg-mint-tint' : ''}`}
      >
        <span
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${unread ? 'bg-mint-soft text-link' : 'bg-divider text-muted'}`}
          aria-hidden="true"
        >
          <Icon name="wallet" size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`text-sm text-ink ${unread ? 'font-semibold' : 'font-medium'}`}>
              {notification.title}
            </span>
            <span className="shrink-0 text-xs text-muted">
              {notificationTime(notification.created_at)}
            </span>
          </span>
          {notification.body ? (
            <span className="mt-0.5 block text-[13px] break-words text-muted">
              {notification.body}
            </span>
          ) : null}
        </span>
        {unread ? (
          <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-mint-dark">
            <span className="sr-only">Não lida</span>
          </span>
        ) : null}
      </button>
    </li>
  )
}

/** Lista com "marcar todas como lidas"; abrir uma marca como lida e vai para a conta. */
export function NotificationList({ onNavigate }: { onNavigate: () => void }) {
  const navigate = useNavigate()
  const { notifications, unread, loading, error, markRead, markAllRead } = useNotifications({
    withList: true,
  })

  function open(notification: AppNotification) {
    if (notification.read_at == null) void markRead(notification.id)
    onNavigate()
    if (notification.link) void navigate(notification.link)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <p className="text-[13px] text-muted">
          {unread === 0 ? 'Tudo lido' : `${unread} não ${unread === 1 ? 'lida' : 'lidas'}`}
        </p>
        {unread > 0 ? (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="rounded-lg px-2 py-1.5 text-[13px] font-semibold text-link hover:bg-subtle focus-visible:outline-2 focus-visible:outline-mint-dark"
          >
            Marcar todas como lidas
          </button>
        ) : null}
      </div>
      {loading ? (
        <p className="py-6 text-center text-sm text-muted">Carregando…</p>
      ) : error ? (
        <p role="alert" className="py-6 text-center text-sm text-danger">
          Não foi possível carregar as notificações.
        </p>
      ) : notifications.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-sm font-semibold text-ink">Nenhuma notificação</p>
          <p className="mx-auto mt-1 max-w-[260px] text-[13px] text-muted">
            No dia do vencimento de uma conta a pagar ou a receber, o lembrete aparece aqui.
          </p>
        </div>
      ) : (
        <ul className="-mx-1 flex flex-col gap-1">
          {notifications.map((notification) => (
            <NotificationItem key={notification.id} notification={notification} onOpen={open} />
          ))}
        </ul>
      )}
    </div>
  )
}

export function NotificationsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Notificações" placement="side">
      {open ? <NotificationList onNavigate={onClose} /> : null}
    </Sheet>
  )
}

/**
 * Sino com contador de não lidas. "popover" (barra do desktop) abre a lista logo abaixo;
 * "sheet" (mobile) abre um painel. Só aparece para quem recebe lembretes (proprietário e admin).
 */
export function NotificationBell({
  mode = 'popover',
  tone = 'light',
}: {
  mode?: 'popover' | 'sheet'
  tone?: 'light' | 'dark'
}) {
  const { enabled, unread } = useNotifications()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open || mode !== 'popover') return
    function onDown(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, mode])

  if (!enabled) return null

  const toneClass =
    tone === 'dark'
      ? 'text-white hover:bg-white/10 focus-visible:outline-mint'
      : 'border border-line-soft bg-white text-ink hover:border-dash hover:bg-subtle focus-visible:outline-mint-dark'

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={bellLabel(unread)}
        aria-haspopup={mode === 'popover' ? 'dialog' : undefined}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={`relative flex h-10 w-10 items-center justify-center rounded-[10px] focus-visible:outline-2 ${toneClass}`}
      >
        <Icon name="bell" size={18} />
        <UnreadBadge count={unread} className="-top-1.5 -right-1.5" />
      </button>
      {mode === 'popover' && open ? (
        <div
          role="dialog"
          aria-label="Notificações"
          className="absolute right-0 z-30 mt-2 w-[380px] rounded-2xl border border-line-soft bg-white shadow-float"
        >
          <div className="border-b border-divider px-4 pt-3 pb-2">
            <h2 className="text-[15px] font-semibold text-ink">Notificações</h2>
          </div>
          <div className="no-scrollbar max-h-[min(480px,70vh)] overflow-y-auto px-3 pt-2 pb-3">
            <NotificationList onNavigate={() => setOpen(false)} />
          </div>
        </div>
      ) : null}
      {mode === 'sheet' ? <NotificationsSheet open={open} onClose={() => setOpen(false)} /> : null}
    </div>
  )
}
