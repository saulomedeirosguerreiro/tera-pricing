import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { NewQuoteChooser, type NewQuoteMode } from '../../app/quotes/NewQuoteChooser'
import { Button } from '../Button'
import { Icon } from '../icons'
import { NotificationBell } from './NotificationBell'
import { sectionFor } from './nav'
import { useCrumbValue } from './crumbContext'

/** Barra superior do desktop: breadcrumb, busca (Ctrl K) e "Novo orçamento". */
export function TopBar({ onSearch }: { onSearch: () => void }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const section = sectionFor(pathname)
  const crumb = useCrumbValue()
  const isRoot = pathname === section.to
  const [chooserOpen, setChooserOpen] = useState(false)

  return (
    <header className="sticky top-0 z-20 hidden items-center gap-4 border-b border-line-soft bg-white/95 px-8 py-3.5 backdrop-blur lg:flex">
      <nav aria-label="Você está em" className="min-w-0 text-[13px]">
        <ol className="flex items-center gap-1.5 text-muted">
          <li>
            <Link
              to="/"
              className="rounded hover:text-ink focus-visible:outline-2 focus-visible:outline-mint-dark"
            >
              Início
            </Link>
          </li>
          {section.to === '/' ? null : (
            <>
              <li aria-hidden="true">/</li>
              <li>
                {isRoot ? (
                  <span aria-current="page" className="font-semibold text-ink">
                    {section.label}
                  </span>
                ) : (
                  <Link
                    to={section.to}
                    className="rounded hover:text-ink focus-visible:outline-2 focus-visible:outline-mint-dark"
                  >
                    {section.label}
                  </Link>
                )}
              </li>
            </>
          )}
          {!isRoot && crumb ? (
            <>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="truncate font-semibold text-ink">
                {crumb}
              </li>
            </>
          ) : null}
          {section.to === '/' ? (
            <>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="font-semibold text-ink">
                Painel
              </li>
            </>
          ) : null}
        </ol>
      </nav>
      <span className="flex-1" />
      <button
        type="button"
        onClick={onSearch}
        data-tour="search"
        className="flex h-10 w-[320px] items-center gap-2 rounded-[10px] border border-line-soft bg-subtle px-3 text-left text-sm text-[#8a93a5] hover:border-dash focus-visible:outline-2 focus-visible:outline-mint-dark"
      >
        <Icon name="search" size={17} />
        <span className="flex-1 truncate">Buscar produtos, clientes, orçamentos…</span>
        <kbd className="rounded-md border border-line-soft bg-white px-1.5 py-0.5 font-sans text-[11px] text-muted">
          Ctrl K
        </kbd>
      </button>
      <NotificationBell />
      {pathname === '/quotes/new' ? null : (
        <div className="flex items-center gap-2" data-tour="new-quote">
          <Button
            variant="secondary"
            onClick={() => void navigate('/quotes/new?mode=quick')}
            title="Orçamento rápido: itens digitados, sem catálogo"
          >
            <Icon name="zap" size={16} strokeWidth={2.2} className="text-warn" />
            Orçamento rápido
          </Button>
          <Button onClick={() => setChooserOpen(true)}>
            <Icon name="plus" size={16} strokeWidth={2.2} />
            Novo orçamento
          </Button>
        </div>
      )}
      {/* Fechar sem escolher só fecha: ao contrário do modal de /quotes/new, aqui dá para desistir. */}
      <NewQuoteChooser
        open={chooserOpen}
        onChoose={(mode: NewQuoteMode) => {
          setChooserOpen(false)
          void navigate(`/quotes/new?mode=${mode}`)
        }}
        onClose={() => setChooserOpen(false)}
      />
    </header>
  )
}
