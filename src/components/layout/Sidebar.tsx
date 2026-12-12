import { useQuery } from '@tanstack/react-query'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { publicAssetUrl } from '../../lib/api/organizations'
import { listOperationProfiles } from '../../lib/api/operationProfiles'
import { listQuotes } from '../../lib/api/quotes'
import { useAuth } from '../../lib/auth/AuthProvider'
import { useOrg } from '../../lib/org/OrgProvider'
import { supabase } from '../../lib/supabase/client'
import { Icon, TeraLogo } from '../icons'
import { slideSpring } from '../../lib/motion/tokens'
import { initials } from '../../lib/text'
import { canSeeCosts, displayNameFromEmail, navGroupsFor, ROLE_LABEL } from './nav'

const COLLAPSED_KEY = 'tera:sidebarCollapsed'

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Texto que só existe com o menu aberto: surge em fade depois que a largura começa a abrir e
 * some rápido ao recolher. Nada anima no primeiro render.
 */
function Reveal({
  show,
  exit = false,
  className,
  children,
}: {
  show: boolean
  /** Anima também a saída: só onde o layout em volta não muda ao recolher. */
  exit?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <AnimatePresence initial={false}>
      {show ? (
        <m.div
          className={className}
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0, transition: { duration: 0.18, delay: 0.06 } }}
          exit={exit ? { opacity: 0, transition: { duration: 0.08 } } : undefined}
        >
          {children}
        </m.div>
      ) : null}
    </AnimatePresence>
  )
}

/** Menu lateral do desktop (≥ lg): 248 px aberto, 76 px recolhido, estado salvo no navegador. */
export function Sidebar() {
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const { session } = useAuth()
  const { memberships, activeMembership, setActiveOrgId } = useOrg()
  const org = activeMembership?.organization
  const role = activeMembership?.role
  const showCosts = canSeeCosts(role)

  const profilesQuery = useQuery({
    queryKey: ['operation-profiles', org?.id],
    queryFn: () => listOperationProfiles(org!.id),
    enabled: !!org && showCosts,
  })
  const quotesQuery = useQuery({
    queryKey: ['quotes', org?.id],
    queryFn: () => listQuotes(org!.id),
    enabled: !!org,
  })
  const openQuotes = (quotesQuery.data ?? []).filter(
    (q) => q.status === 'draft' || q.status === 'sent',
  ).length
  const profile = profilesQuery.data?.[0]

  function toggle() {
    setCollapsed((value) => {
      const next = !value
      try {
        localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0')
      } catch {
        // armazenamento indisponível (modo privado): só não persiste
      }
      return next
    })
  }

  const userName = displayNameFromEmail(session?.user.email)

  return (
    <m.aside
      layoutRoot
      aria-label="Menu lateral"
      className={`sticky top-0 z-30 hidden h-dvh shrink-0 bg-ink text-white transition-[width] duration-200 lg:block ${collapsed ? 'w-[76px]' : 'w-[248px]'}`}
    >
      <button
        type="button"
        onClick={toggle}
        aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
        aria-expanded={!collapsed}
        title={collapsed ? 'Expandir menu' : 'Recolher menu'}
        className="absolute top-[30px] -right-3.5 z-10 flex size-7 items-center justify-center rounded-full border border-line-soft bg-white text-ink shadow-[0_2px_6px_rgba(10,22,51,0.18)] transition-colors hover:border-mint-dark hover:bg-mint-soft hover:text-link focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
      >
        <Icon name={collapsed ? 'panelLeftOpen' : 'panelLeftClose'} size={16} strokeWidth={2} />
      </button>

      <div className="flex h-full flex-col gap-1.5 overflow-hidden px-3 py-4 short:py-3">
        <div
          className={`mb-3 flex shrink-0 items-center gap-2.5 short:mb-2 ${collapsed ? 'justify-center' : 'px-1.5'}`}
        >
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-mint"
            aria-label="tera — ir para o painel"
          >
            <TeraLogo size={36} />
            <Reveal show={!collapsed}>
              <span className="font-display text-xl font-bold tracking-tight">tera</span>
            </Reveal>
          </Link>
        </div>

        {org ? (
          <div
            className={`mb-2 shrink-0 rounded-[10px] bg-ink-2 ${collapsed ? 'p-1.5' : 'px-2.5 py-2'}`}
          >
            <div className="flex items-center gap-2.5">
              {org.logo_path ? (
                <img
                  src={publicAssetUrl(org.logo_path)}
                  alt=""
                  title={collapsed ? org.name : undefined}
                  className="h-7 w-7 shrink-0 rounded-lg bg-white object-contain"
                />
              ) : (
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-ink-3 text-[11px] font-bold"
                  title={collapsed ? org.name : undefined}
                  aria-hidden="true"
                >
                  {initials(org.name)}
                </span>
              )}
              <Reveal show={!collapsed} className="min-w-0 flex-1">
                {memberships.length > 1 ? (
                  <label className="block">
                    <span className="sr-only">Empresa ativa</span>
                    <select
                      value={org.id}
                      onChange={(e) => setActiveOrgId(e.target.value)}
                      className="w-full cursor-pointer truncate bg-transparent text-sm font-semibold text-white outline-none focus-visible:outline-2 focus-visible:outline-mint [&>option]:text-ink"
                    >
                      {memberships.map((m) => (
                        <option key={m.organizationId} value={m.organizationId}>
                          {m.organization.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <p className="truncate text-sm font-semibold">{org.name}</p>
                )}
                <p className="text-xs text-on-dark-2">{role ? ROLE_LABEL[role] : ''}</p>
              </Reveal>
            </div>
          </div>
        ) : null}

        <m.div
          layoutScroll
          className="no-scrollbar -mx-1 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-1"
        >
          <nav aria-label="Navegação principal" className="flex flex-col gap-1">
            {navGroupsFor(role).map((group) => (
              <div
                key={group.key}
                role="group"
                aria-label={group.label ?? undefined}
                className="flex flex-col gap-1"
              >
                {group.label == null ? null : collapsed ? (
                  <div className="mx-auto my-1.5 h-px w-8 bg-white/10" aria-hidden="true" />
                ) : (
                  <p className="px-3 pt-3 pb-0.5 text-[11px] font-semibold tracking-wider text-on-dark-2 uppercase short:pt-2">
                    {group.label}
                  </p>
                )}
                {group.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `group relative flex min-h-11 items-center gap-3 overflow-hidden rounded-[10px] text-sm transition-[color,background-color,padding] duration-200 focus-visible:outline-2 focus-visible:outline-mint ${collapsed ? 'px-4' : 'px-3'} ${isActive ? 'font-semibold text-white' : 'text-on-dark hover:bg-white/6 hover:text-white'}`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive ? (
                          // Fundo do item ativo: um só elemento que desliza de um item ao outro.
                          <m.span
                            layoutId="sidebar-active"
                            transition={slideSpring}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-[10px] bg-mint/12"
                          />
                        ) : null}
                        <Icon
                          name={item.icon}
                          size={20}
                          className={`relative shrink-0 ${isActive ? 'text-mint' : ''}`}
                        />
                        {collapsed ? <span className="sr-only">{item.label}</span> : null}
                        <Reveal
                          show={!collapsed}
                          exit
                          className="relative flex min-w-0 flex-1 items-center gap-3 whitespace-nowrap"
                        >
                          <span className="flex-1">{item.label}</span>
                          {item.to === '/quotes' && openQuotes > 0 ? (
                            <m.span
                              key={openQuotes}
                              initial={{ scale: 0.6, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              className="rounded-full bg-mint/16 px-2 py-0.5 text-[11px] font-semibold text-mint"
                              aria-label={`${openQuotes} em aberto`}
                            >
                              {openQuotes}
                            </m.span>
                          ) : null}
                        </Reveal>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>

          <Reveal
            show={!collapsed && showCosts && !!profile}
            className="mt-auto mb-2 shrink-0 rounded-xl border border-white/10 bg-white/[0.04] p-3 short:p-2.5 tiny:hidden"
          >
            <p className="text-[11px] font-semibold tracking-wider text-[#7f8bab] uppercase">
              Modelo de operação
            </p>
            <p className="mt-1 text-sm font-semibold">{profile?.name}</p>
            <p className="text-xs text-on-dark-2">
              {profile?.machines} {profile?.machines === 1 ? 'impressora' : 'impressoras'} ·{' '}
              {profile?.hours_per_day} h/dia
            </p>
            <Link
              to="/settings?tab=profiles"
              className="mt-2 inline-block rounded text-xs font-semibold text-mint hover:underline focus-visible:outline-2 focus-visible:outline-mint"
            >
              Ajustar custos →
            </Link>
          </Reveal>
        </m.div>

        <div className="flex shrink-0 flex-col gap-1 border-t border-white/10 pt-3">
          <div className={`flex items-center gap-2.5 ${collapsed ? 'justify-center' : 'px-1'}`}>
            <span
              className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-mint text-xs font-bold text-ink"
              title={collapsed ? userName : undefined}
              aria-hidden="true"
            >
              {initials(userName)}
            </span>
            <Reveal show={!collapsed} className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{userName}</p>
              <p className="truncate text-xs text-on-dark-2">{role ? ROLE_LABEL[role] : ''}</p>
            </Reveal>
            {/* Recolhida, o nome some da tela: o leitor de tela continua anunciando de quem é a conta. */}
            {collapsed ? (
              <span className="sr-only">
                {userName}
                {role ? `, ${ROLE_LABEL[role]}` : ''}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => void supabase.auth.signOut()}
            aria-label="Sair da conta"
            title="Sair da conta"
            className={`flex min-h-11 items-center gap-3 rounded-[10px] text-sm text-on-dark transition-colors hover:bg-white/8 hover:text-white focus-visible:outline-2 focus-visible:outline-mint ${collapsed ? 'w-11 justify-center self-center' : 'px-3'}`}
          >
            <Icon name="logout" size={20} className="shrink-0" />
            <Reveal show={!collapsed} className="whitespace-nowrap">
              Sair da conta
            </Reveal>
          </button>
        </div>
      </div>
    </m.aside>
  )
}
