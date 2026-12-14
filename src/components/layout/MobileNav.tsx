import { AnimatePresence, type Variants } from 'motion/react'
import * as m from 'motion/react-m'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'
import { useOrg } from '../../lib/org/OrgProvider'
import { Icon, TeraLogo, type IconName } from '../icons'
import { AccountSheet } from './AccountSheet'
import { DURATION, EASE_OUT, slideSpring, TAP_SCALE } from '../../lib/motion/tokens'
import { initials } from '../../lib/text'
import { useNotifications } from '../../lib/notifications/useNotifications'
import { unreadLabel } from '../../lib/notifications/time'
import { UnreadBadge } from './NotificationBell'
import {
  displayNameFromEmail,
  MOBILE_MENU_SHORTCUTS,
  mobileTabsFor,
  navGroupsFor,
  navItemsFor,
  ROLE_LABEL,
} from './nav'

// Menu em tela cheia: o painel surge em fade e os blocos sobem em sequência curta.
const menuPanel: Variants = {
  hidden: { opacity: 0 },
  shown: {
    opacity: 1,
    transition: { duration: DURATION.base, staggerChildren: 0.025, delayChildren: 0.03 },
  },
  gone: { opacity: 0, transition: { duration: DURATION.exit } },
}
const menuBlock: Variants = {
  hidden: { opacity: 0, y: 10 },
  shown: { opacity: 1, y: 0, transition: { duration: DURATION.base, ease: EASE_OUT } },
}

function TabLink({ to, label, icon }: { to: string; label: string; icon: IconName }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `relative flex h-[52px] w-[68px] flex-col items-center justify-center gap-[3px] text-[11px] focus-visible:outline-2 focus-visible:outline-mint-dark ${isActive ? 'font-bold text-ink' : 'font-medium text-muted'}`
      }
    >
      {({ isActive }) => (
        <>
          {isActive ? (
            // Um só indicador, que desliza de uma aba à outra.
            <m.span
              layoutId="tab-indicator"
              transition={slideSpring}
              aria-hidden="true"
              className="absolute inset-x-0 top-0 mx-auto h-[3px] w-6 rounded-full bg-ink"
            />
          ) : null}
          <m.span whileTap={TAP_SCALE} className="flex flex-col items-center gap-[3px]">
            <Icon name={icon} size={24} strokeWidth={isActive ? 2.3 : 1.7} />
            {label}
          </m.span>
        </>
      )}
    </NavLink>
  )
}

/** Barra inferior do mobile (< lg): Início, Orçamentos, "Novo orçamento", Financeiro, Menu. */
export function MobileTabBar({ onMenu, menuOpen }: { onMenu: () => void; menuOpen: boolean }) {
  const { unread } = useNotifications()
  const { activeMembership } = useOrg()
  const tabs = mobileTabsFor(activeMembership?.role)
  return (
    <m.nav
      layoutRoot
      aria-label="Principal"
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line-soft bg-white lg:hidden"
    >
      <div
        data-tour="tabbar"
        className="mx-auto flex h-[68px] max-w-[480px] items-center justify-between px-2"
      >
        {tabs.left.map((tab) => (
          <TabLink key={tab.to} {...tab} />
        ))}
        <Link
          to="/quotes/new"
          aria-label="Novo orçamento"
          data-tour="new-quote-mobile"
          className="-mt-7 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
        >
          <m.span
            whileTap={TAP_SCALE}
            className="flex h-14 w-14 items-center justify-center rounded-2xl bg-ink text-mint shadow-fab"
          >
            <Icon name="plus" size={26} strokeWidth={2.4} />
          </m.span>
        </Link>
        {tabs.right.map((tab) => (
          <TabLink key={tab.to} {...tab} />
        ))}
        <button
          type="button"
          onClick={onMenu}
          aria-expanded={menuOpen}
          data-tour="menu-button"
          aria-label={unread > 0 ? `Menu, ${unread} notificações não lidas` : undefined}
          className="relative flex h-[52px] w-[68px] flex-col items-center justify-center gap-[3px] text-[11px] font-medium text-muted focus-visible:outline-2 focus-visible:outline-mint-dark"
        >
          <span className="relative">
            <Icon name="menu" size={24} strokeWidth={1.7} />
            <UnreadBadge count={unread} className="-top-1.5 -right-2.5" />
          </span>
          Menu
        </button>
      </div>
    </m.nav>
  )
}

/** Menu em tela cheia (navy) do mobile. */
export function MobileMenu({
  open,
  onClose,
  onSearch,
  onNotifications,
}: {
  open: boolean
  onClose: () => void
  onSearch: () => void
  onNotifications: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [accountOpen, setAccountOpen] = useState(false)
  const { session } = useAuth()
  const { activeMembership } = useOrg()
  const org = activeMembership?.organization
  const role = activeMembership?.role
  const userName = displayNameFromEmail(session?.user.email)
  const notifications = useNotifications()
  const shortcuts = navItemsFor(role).filter((item) => MOBILE_MENU_SHORTCUTS.includes(item.to))
  // O Painel e os atalhos já têm lugar próprio: não se repetem na lista.
  const groups = navGroupsFor(role)
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => item.to !== '/' && !MOBILE_MENU_SHORTCUTS.includes(item.to),
      ),
    }))
    .filter((group) => group.items.length > 0)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    }
  }, [open])

  // O <dialog> só fecha depois que o painel termina de sair: assim a saída é visível.
  function closeDialog() {
    const dialog = ref.current
    if (!dialog?.open) return
    if (typeof dialog.close === 'function') dialog.close()
    else dialog.removeAttribute('open')
  }

  return (
    <>
      <dialog
        ref={ref}
        aria-label="Menu"
        onClose={onClose}
        onCancel={(e) => {
          e.preventDefault()
          onClose()
        }}
        className="m-0 h-full max-h-none w-full max-w-none bg-transparent p-0 text-white backdrop:bg-transparent open:flex open:flex-col lg:hidden [&:not([open])]:hidden"
      >
        <AnimatePresence onExitComplete={closeDialog}>
          {open ? (
            <m.div
              key="menu"
              variants={menuPanel}
              initial="hidden"
              animate="shown"
              exit="gone"
              className="no-scrollbar flex flex-1 flex-col overflow-y-auto bg-ink px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
            >
              <m.div variants={menuBlock} className="mb-5 flex items-center justify-between">
                <span className="flex items-center gap-2.5">
                  <TeraLogo size={40} />
                  <span className="font-display text-[22px] font-bold">tera</span>
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar menu"
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-on-dark hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-mint"
                >
                  <Icon name="close" size={22} />
                </button>
              </m.div>

              {org ? (
                <m.div variants={menuBlock}>
                  {/* Mesma porta do desktop: o card da empresa abre o menu da conta. */}
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      setAccountOpen(true)
                    }}
                    aria-haspopup="dialog"
                    aria-label={`Sua conta — ${org.name}`}
                    className="mb-4 flex min-h-16 w-full items-center gap-3 rounded-2xl bg-ink-2 px-3 text-left hover:bg-ink-3 focus-visible:outline-2 focus-visible:outline-mint"
                  >
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink-3 text-sm font-bold"
                      aria-hidden="true"
                    >
                      {initials(org.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">{org.name}</p>
                      <p className="text-[13px] text-on-dark-2">{role ? ROLE_LABEL[role] : ''}</p>
                    </div>
                    <Icon name="chevronsUpDown" size={18} className="shrink-0 text-on-dark-2" />
                  </button>
                </m.div>
              ) : null}

              <m.button
                variants={menuBlock}
                type="button"
                onClick={() => {
                  onClose()
                  onSearch()
                }}
                className="mb-4 flex h-12 items-center gap-2 rounded-xl bg-white/8 px-3 text-left text-[15px] text-on-dark focus-visible:outline-2 focus-visible:outline-mint"
              >
                <Icon name="search" size={20} />
                Buscar produtos, clientes, orçamentos…
              </m.button>

              {notifications.enabled ? (
                <m.button
                  variants={menuBlock}
                  type="button"
                  onClick={() => {
                    onClose()
                    onNotifications()
                  }}
                  className="mb-4 flex min-h-12 items-center gap-3 rounded-xl bg-white/8 px-3 text-left text-[15px] text-on-dark focus-visible:outline-2 focus-visible:outline-mint"
                >
                  <Icon name="bell" size={20} />
                  <span className="flex-1">Notificações</span>
                  {notifications.unread > 0 ? (
                    <span className="rounded-full bg-bad px-2 py-0.5 text-xs font-bold text-white">
                      {unreadLabel(notifications.unread)}
                      <span className="sr-only"> não lidas</span>
                    </span>
                  ) : null}
                </m.button>
              ) : null}

              <nav aria-label="Navegação principal" className="flex flex-col">
                <m.div variants={menuBlock} className="mb-2 grid grid-cols-2 gap-2.5">
                  {shortcuts.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `flex min-h-16 items-center gap-2.5 rounded-xl px-3.5 text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-mint ${isActive ? 'bg-mint/16 text-white' : 'bg-ink-2 text-white'}`
                      }
                    >
                      <Icon name={item.icon} size={22} className="text-mint" />
                      {item.label}
                    </NavLink>
                  ))}
                </m.div>
                {groups.map((group) => (
                  <m.div
                    variants={menuBlock}
                    key={group.key}
                    role="group"
                    aria-label={group.label ?? undefined}
                  >
                    {group.label ? (
                      <p className="px-1 pt-4 pb-1 text-[11px] font-semibold tracking-wider text-on-dark-2 uppercase">
                        {group.label}
                      </p>
                    ) : null}
                    {group.items.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/'}
                        onClick={onClose}
                        className={({ isActive }) =>
                          `flex min-h-[52px] items-center gap-3 rounded-xl px-2 text-base focus-visible:outline-2 focus-visible:outline-mint ${isActive ? 'bg-mint/12 font-semibold text-white' : 'text-on-dark'}`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <Icon
                              name={item.icon}
                              size={22}
                              className={isActive ? 'text-mint' : ''}
                            />
                            <span className="flex-1">{item.label}</span>
                            <Icon name="chevronRight" size={18} className="text-on-dark-2" />
                          </>
                        )}
                      </NavLink>
                    ))}
                  </m.div>
                ))}
              </nav>

              <span className="flex-1" />

              <m.div
                variants={menuBlock}
                className="mt-6 flex flex-col gap-3 border-t border-white/10 pt-4"
              >
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    setAccountOpen(true)
                  }}
                  aria-haspopup="dialog"
                  className="flex items-center gap-3 rounded-2xl px-1 py-1 text-left hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-mint"
                >
                  <span
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-mint text-sm font-bold text-ink"
                    aria-hidden="true"
                  >
                    {initials(userName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{userName}</p>
                    <p className="text-[13px] text-on-dark-2">Ver conta e sair</p>
                  </div>
                  <Icon name="chevronRight" size={18} className="shrink-0 text-on-dark-2" />
                </button>
              </m.div>
            </m.div>
          ) : null}
        </AnimatePresence>
      </dialog>
      {accountOpen ? <AccountSheet open onClose={() => setAccountOpen(false)} /> : null}
    </>
  )
}
