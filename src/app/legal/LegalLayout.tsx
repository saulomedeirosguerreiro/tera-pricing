import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Icon, TeraLogo } from '../../components/icons'
import { SUPPORT_LABEL, supportWhatsappUrl } from '../../lib/support'

/** Data em que o texto foi revisado pela última vez. Atualize ao mexer no conteúdo. */
export const LEGAL_UPDATED_AT = '12 de dezembro de 2026'

/**
 * Moldura dos documentos (termos e privacidade): rota pública, sem o shell do app, para servir
 * tanto a quem ainda não entrou quanto a quem já está dentro.
 */
export function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  const navigate = useNavigate()
  return (
    <div className="min-h-dvh bg-ice">
      <header className="bg-ink">
        <div className="mx-auto flex h-16 max-w-[760px] items-center justify-between gap-3 px-4 sm:px-8">
          <Link
            to="/"
            className="flex items-center gap-3 rounded focus-visible:outline-2 focus-visible:outline-mint"
          >
            <TeraLogo size={32} />
            <span className="font-display text-xl font-bold tracking-tight text-white">tera</span>
          </Link>
          <button
            type="button"
            onClick={() => void navigate(-1)}
            className="flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-on-dark hover:text-white focus-visible:outline-2 focus-visible:outline-mint"
          >
            <Icon name="chevronLeft" size={16} strokeWidth={2} />
            Voltar
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[760px] px-4 pt-8 pb-16 sm:px-8">
        <h1 className="font-display text-[26px] font-bold tracking-tight text-ink sm:text-[32px]">
          {title}
        </h1>
        <p className="mt-2 text-sm text-muted">Última atualização: {LEGAL_UPDATED_AT}.</p>
        <p className="mt-4 rounded-xl border border-warn-line bg-warn-surface px-4 py-3 text-sm text-warn-ink">
          Este é um texto padrão, escrito para descrever como o tera funciona. Ele ainda não passou
          por revisão jurídica.
        </p>

        <div className="mt-8 flex flex-col gap-8">{children}</div>

        <p className="mt-10 border-t border-line-soft pt-6 text-sm text-muted">
          Dúvidas sobre este documento? Fale com a gente no WhatsApp{' '}
          <a
            href={supportWhatsappUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-link hover:text-link-hover focus-visible:outline-2 focus-visible:outline-mint-dark"
          >
            {SUPPORT_LABEL}
          </a>
          .
        </p>
      </main>
    </div>
  )
}

/** Seção de um documento: título e parágrafos. */
export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
      <div className="flex flex-col gap-3 text-[15px] leading-relaxed text-label">{children}</div>
    </section>
  )
}

/** Lista de itens dentro de uma seção. */
export function LegalList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="flex list-disc flex-col gap-2 pl-5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  )
}
