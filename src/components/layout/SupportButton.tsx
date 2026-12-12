import { useLocation } from 'react-router'
import { supportWhatsappUrl } from '../../lib/support'
import { Icon } from '../icons'

/**
 * No celular essas telas já têm uma barra de ação fixa acima da barra de abas; a bolha ficaria
 * por cima dela. Nelas o atendimento continua no menu da conta.
 */
const CROWDED = [/^\/quotes\/[^/]+$/, /^\/products\/[^/]+$/, /^\/commissions$/]

/** Atendimento sempre à mão: bolha fixa no canto inferior direito. */
export function SupportButton() {
  const { pathname } = useLocation()
  const crowded = CROWDED.some((re) => re.test(pathname))
  return (
    <a
      href={supportWhatsappUrl('Olá! Preciso de ajuda com o tera.')}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Falar com o atendimento no WhatsApp"
      title="Falar com o atendimento"
      className={`fixed right-4 bottom-[calc(68px+0.75rem+env(safe-area-inset-bottom))] z-20 flex h-12 w-12 items-center justify-center rounded-full bg-ink text-mint shadow-fab transition-colors hover:bg-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark lg:right-6 lg:bottom-6 lg:flex ${crowded ? 'max-lg:hidden' : ''}`}
    >
      <Icon name="message" size={22} strokeWidth={2} />
    </a>
  )
}
