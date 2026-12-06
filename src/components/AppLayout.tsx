import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { useOrg } from '../lib/org/OrgProvider'
import { supabase } from '../lib/supabase/client'

const navItems = [
  { to: '/', label: 'Dashboard' },
  { to: '/products', label: 'Produtos' },
  { to: '/customers', label: 'Clientes' },
  { to: '/quotes', label: 'Orçamento / Pedido' },
  { to: '/settings', label: 'Configurações' },
]

const linkClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? 'font-semibold text-mint' : 'text-white/80 hover:text-white'

export function AppLayout() {
  const { memberships, activeMembership, setActiveOrgId } = useOrg()
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="min-h-screen bg-ice">
      <header className="bg-ink text-white print:hidden">
        <div className="flex items-center gap-4 px-4 py-3 sm:px-6">
          <span className="font-display text-xl font-bold">tera</span>
          <nav aria-label="Navegação principal" className="hidden gap-4 text-sm sm:flex">
            {navItems.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.to === '/'} className={linkClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <span className="flex-1" />
          {memberships.length > 1 && activeMembership ? (
            <label className="hidden items-center gap-2 text-sm text-white/80 sm:flex">
              <span className="sr-only">Empresa ativa</span>
              <select
                className="rounded-lg border border-white/20 bg-ink-2 px-2 py-1 text-sm text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint"
                value={activeMembership.organizationId}
                onChange={(e) => setActiveOrgId(e.target.value)}
              >
                {memberships.map((m) => (
                  <option key={m.organizationId} value={m.organizationId}>
                    {m.organization.name}
                  </option>
                ))}
              </select>
            </label>
          ) : activeMembership ? (
            <span className="hidden text-sm text-white/80 sm:inline">
              {activeMembership.organization.name}
            </span>
          ) : null}
          <button
            className="hidden rounded-lg border border-white/20 px-3 py-1 text-sm hover:border-white/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint sm:inline-block"
            onClick={() => void supabase.auth.signOut()}
          >
            Sair
          </button>
          <button
            type="button"
            className="rounded-lg border border-white/20 p-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint sm:hidden"
            aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
        {menuOpen ? (
          <nav
            aria-label="Navegação principal"
            className="flex flex-col gap-1 border-t border-white/10 px-4 py-3 sm:hidden"
          >
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-ink-2 font-semibold text-mint' : 'text-white/80'}`
                }
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </NavLink>
            ))}
            {memberships.length > 1 && activeMembership ? (
              <label className="mt-1 flex flex-col gap-1 px-3 text-xs text-white/70">
                Empresa ativa
                <select
                  className="rounded-lg border border-white/20 bg-ink-2 px-2 py-1 text-sm text-white"
                  value={activeMembership.organizationId}
                  onChange={(e) => setActiveOrgId(e.target.value)}
                >
                  {memberships.map((m) => (
                    <option key={m.organizationId} value={m.organizationId}>
                      {m.organization.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <button
              className="mt-1 rounded-lg border border-white/20 px-3 py-2 text-left text-sm hover:border-white/50"
              onClick={() => void supabase.auth.signOut()}
            >
              Sair
            </button>
          </nav>
        ) : null}
      </header>
      <main id="conteudo-principal">
        <Outlet />
      </main>
    </div>
  )
}
