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

export function AppLayout() {
  const { memberships, activeMembership, setActiveOrgId } = useOrg()

  return (
    <div className="min-h-screen bg-ice">
      <header className="flex items-center gap-4 bg-ink px-6 py-3 text-white print:hidden">
        <span className="font-display text-xl font-bold">tera</span>
        <nav className="flex gap-4 text-sm">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                isActive ? 'font-semibold text-mint' : 'text-white/80 hover:text-white'
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <span className="flex-1" />
        {memberships.length > 1 && activeMembership ? (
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
        ) : activeMembership ? (
          <span className="text-sm text-white/80">{activeMembership.organization.name}</span>
        ) : null}
        <button
          className="rounded-lg border border-white/20 px-3 py-1 text-sm hover:border-white/50"
          onClick={() => void supabase.auth.signOut()}
        >
          Sair
        </button>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  )
}
