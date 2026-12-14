import { useLocation } from 'react-router'
import { supportWhatsappUrl } from '../../lib/support'
import { setSupportHidden, useSupportHidden } from '../../lib/supportPreference'
import { useTour } from '../../lib/tour/tourContext'
import { Icon } from '../icons'
import { track } from '../../lib/analytics/ga'

/**
 * No celular essas telas já têm uma barra de ação fixa acima da barra de abas; a bolha ficaria
 * por cima dela. Nelas o atendimento continua no menu da conta.
 */
const CROWDED = [/^\/quotes\/[^/]+$/, /^\/products\/[^/]+$/, /^\/commissions$/]

/**
 * Atendimento sempre à mão: bolha fixa no canto inferior direito, que dá para fechar.
 *
 * Em `auth` (telas de entrada) muda o que depende do app: não há barra de abas embaixo, então a
 * bolha desce; e não há como trazê-la de volta sem conta, então ela não oferece o X.
 */
export function SupportButton({ variant = 'app' }: { variant?: 'app' | 'auth' } = {}) {
  const { pathname } = useLocation()
  const hidden = useSupportHidden()
  // Durante o tour a bolha sai de cena para não cobrir os balões.
  const { running: touring } = useTour()
  if (hidden || touring) return null

  const auth = variant === 'auth'
  const crowded = !auth && CROWDED.some((re) => re.test(pathname))
  const bottom = auth
    ? 'bottom-[calc(0.75rem+env(safe-area-inset-bottom))]'
    : 'bottom-[calc(68px+0.75rem+env(safe-area-inset-bottom))]'
  return (
    <div
      className={`fixed right-4 ${bottom} z-20 lg:right-6 lg:bottom-6 ${crowded ? 'max-lg:hidden' : ''}`}
    >
      <a
        href={supportWhatsappUrl()}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => track('support_clicked', { from: auth ? 'login' : 'app' })}
        aria-label="Falar com o atendimento no WhatsApp"
        title="Falar com o atendimento"
        className="flex h-12 w-12 items-center justify-center rounded-full bg-ink text-mint shadow-fab transition-colors hover:bg-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
      >
        <Icon name="message" size={22} strokeWidth={2} />
      </a>
      {auth ? null : (
        <button
          type="button"
          onClick={() => setSupportHidden(true)}
          aria-label="Ocultar o botão de atendimento"
          title="Ocultar. Você pode trazer de volta no seu perfil."
          className="absolute -top-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-line-soft bg-white text-muted shadow-float transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
        >
          <Icon name="close" size={14} strokeWidth={2.4} />
        </button>
      )}
    </div>
  )
}
