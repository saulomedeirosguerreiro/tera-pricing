import { useQuery } from '@tanstack/react-query'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { publicAssetUrl } from '../../lib/api/organizations'
import { listOperationProfiles } from '../../lib/api/operationProfiles'
import { listQuotes } from '../../lib/api/quotes'
import { useOrg } from '../../lib/org/OrgProvider'
import { Icon, TeraLogo } from '../icons'
import { AccountSheet } from './AccountSheet'
import { slideSpring } from '../../lib/motion/tokens'
import { initials } from '../../lib/text'
import { canSeeCosts, navGroupsFor, ROLE_LABEL } from './nav'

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
  const [accountOpen, setAccountOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const { activeMembership } = useOrg()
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

  return (
    <m.aside
      layoutRoot
      aria-label="Menu lateral"
      data-tour="sidebar"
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
          // O card da empresa é a porta da conta: abre o menu com perfil, troca de empresa,
          // documentos, atendimento e a saída.
          <button
            type="button"
            onClick={() => setAccountOpen(true)}
            aria-haspopup="dialog"
            aria-label={`Sua conta — ${org.name}`}
            data-tour="account"
            title={collapsed ? org.name : undefined}
            className={`mb-2 flex shrink-0 items-center gap-2.5 rounded-[10px] bg-ink-2 text-left transition-colors hover:bg-ink-3 focus-visible:outline-2 focus-visible:outline-mint ${collapsed ? 'justify-center p-1.5' : 'px-2.5 py-2'}`}
          >
            {org.logo_path ? (
              <img
                src={publicAssetUrl(org.logo_path)}
                alt=""
                className="h-7 w-7 shrink-0 rounded-lg bg-white object-contain"
              />
            ) : (
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-ink-3 text-[11px] font-bold"
                aria-hidden="true"
              >
                {initials(org.name)}
              </span>
            )}
            <Reveal show={!collapsed} className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{org.name}</p>
              <p className="truncate text-xs text-on-dark-2">{role ? ROLE_LABEL[role] : ''}</p>
            </Reveal>
            {collapsed ? null : (
              <Icon name="chevronsUpDown" size={16} className="shrink-0 text-on-dark-2" />
            )}
          </button>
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
      </div>
      <AccountSheet open={accountOpen} onClose={() => setAccountOpen(false)} />
    </m.aside>
  )
}
