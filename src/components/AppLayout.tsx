import { useEffect, useState } from 'react'
import { Outlet } from 'react-router'
import { BillingBanner, BlockedModal } from '../app/billing/BillingGate'
import { CommandPalette } from './layout/CommandPalette'
import { MobileMenu, MobileTabBar } from './layout/MobileNav'
import { NotificationsSheet } from './layout/NotificationBell'
import { CrumbProvider } from './layout/PageCrumb'
import { Sidebar } from './layout/Sidebar'
import { SupportButton } from './layout/SupportButton'
import { TopBar } from './layout/TopBar'
import { TourProvider } from './tour/TourProvider'
import { ConfirmProvider } from './ui/ConfirmDialog'
import { useAnalyticsIdentity } from '../lib/analytics/useAnalyticsIdentity'

/** Shell do app: menu lateral recolhível (desktop) ou barra inferior + menu em tela cheia (mobile). */
export function AppLayout() {
  useAnalyticsIdentity()
  const [searchOpen, setSearchOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <CrumbProvider>
      <ConfirmProvider>
        <TourProvider>
          <div className="flex min-h-screen bg-ice">
            <a
              href="#conteudo-principal"
              className="sr-only z-50 rounded-lg bg-ink px-3 py-2 text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
            >
              Pular para o conteúdo
            </a>
            <Sidebar />
            <div className="flex min-w-0 flex-1 flex-col">
              <TopBar onSearch={() => setSearchOpen(true)} />
              <main id="conteudo-principal" className="min-w-0 flex-1">
                <BillingBanner />
                <Outlet />
              </main>
            </div>
          </div>
          <MobileTabBar onMenu={() => setMenuOpen(true)} menuOpen={menuOpen} />
          <MobileMenu
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            onSearch={() => setSearchOpen(true)}
            onNotifications={() => setNotificationsOpen(true)}
          />
          <NotificationsSheet
            open={notificationsOpen}
            onClose={() => setNotificationsOpen(false)}
          />
          <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
          <SupportButton />
          {/* Sem assinatura ativa: o painel abre como <dialog> modal, que já deixa o resto inerte. */}
          <BlockedModal />
        </TourProvider>
      </ConfirmProvider>
    </CrumbProvider>
  )
}
