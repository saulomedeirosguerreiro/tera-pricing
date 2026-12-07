import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon, TeraLogo } from '../../../components/icons'
import { AuthHero, AuthHeroMobile } from './AuthHero'

type AuthLayoutProps = {
  heroTitle: string
  heroSubtitle: string
  /** Mostra o hero alto com título (login) em vez do hero curto no mobile. */
  tallMobileHero?: boolean
  back?: { to: string; label: string }
  /** Texto/link no canto superior direito (só desktop). */
  topAside?: ReactNode
  /** Conteúdo acima do cartão (ex.: etapas do cadastro). */
  above?: ReactNode
  footer?: ReactNode
  maxWidth?: 'sm' | 'md'
  children: ReactNode
}

/** Estrutura das telas de acesso: hero à esquerda no desktop, hero curto no topo no mobile. */
export function AuthLayout({
  heroTitle,
  heroSubtitle,
  tallMobileHero = false,
  back,
  topAside,
  above,
  footer,
  maxWidth = 'sm',
  children,
}: AuthLayoutProps) {
  const widthClass = maxWidth === 'md' ? 'lg:max-w-[440px]' : 'lg:max-w-[400px]'
  return (
    <div className="flex min-h-dvh flex-col bg-white text-ink lg:h-dvh lg:flex-row lg:overflow-hidden lg:bg-ice">
      <div className="hidden p-4 lg:flex lg:w-[44%] lg:shrink-0 xl:w-1/2 tiny:p-3">
        <AuthHero title={heroTitle} subtitle={heroSubtitle} />
      </div>

      <div className="lg:hidden">
        <div className="relative">
          <AuthHeroMobile title={heroTitle} tall={tallMobileHero} />
          {!tallMobileHero ? (
            <div className="absolute inset-x-0 top-3 flex items-center justify-between pr-4 pl-1">
              {back ? (
                <Link
                  to={back.to}
                  aria-label={back.label}
                  className="flex size-11 items-center justify-center rounded-xl text-white focus-visible:outline-2 focus-visible:outline-white"
                >
                  <Icon name="chevronLeft" size={22} strokeWidth={2} />
                </Link>
              ) : (
                <span />
              )}
              <TeraLogo size={32} />
            </div>
          ) : null}
        </div>
      </div>

      <main className="relative -mt-6 flex flex-1 flex-col rounded-t-3xl bg-white px-4 pt-6 pb-8 lg:mt-0 lg:min-w-0 lg:overflow-y-auto lg:rounded-none lg:bg-transparent lg:px-8 lg:py-6 short:lg:py-4">
        <div className="hidden items-center justify-between gap-3 text-sm text-muted lg:flex">
          {back ? (
            <Link
              to={back.to}
              className="flex items-center gap-1.5 font-semibold text-label hover:text-ink"
            >
              <Icon name="chevronLeft" size={16} strokeWidth={2} />
              {back.label}
            </Link>
          ) : (
            <span />
          )}
          <div>{topAside}</div>
        </div>

        <div className="flex flex-1 flex-col lg:items-center lg:gap-5 lg:py-6 short:lg:gap-4 short:lg:py-4">
          <span aria-hidden="true" className="hidden lg:block lg:flex-1" />
          {above ? <div className={`mb-5 w-full lg:mb-0 ${widthClass}`}>{above}</div> : null}
          <div
            className={`flex w-full flex-1 flex-col lg:flex-none lg:rounded-[20px] lg:border lg:border-line-soft lg:bg-white lg:p-9 lg:shadow-auth short:lg:p-7 tiny:lg:p-6 ${widthClass}`}
          >
            {children}
          </div>
          <span aria-hidden="true" className="hidden lg:block lg:flex-1" />
        </div>

        {footer ? <p className="hidden text-center text-xs text-muted lg:block">{footer}</p> : null}
      </main>
    </div>
  )
}
