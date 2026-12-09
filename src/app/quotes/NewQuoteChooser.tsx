import { Icon, type IconName } from '../../components/icons'
import { Sheet } from '../../components/ui/Sheet'

export type NewQuoteMode = 'standard' | 'quick'

type Option = {
  mode: NewQuoteMode
  icon: IconName
  title: string
  description: string
  bullets: string[]
  iconClass: string
}

const OPTIONS: Option[] = [
  {
    mode: 'standard',
    icon: 'box',
    title: 'Orçamento padrão',
    description: 'Itens do seu catálogo, com preço e prazo calculados pelos custos da operação.',
    bullets: ['Produtos cadastrados', 'Preço, margem e prazo automáticos'],
    iconClass: 'bg-mint-soft text-link',
  },
  {
    mode: 'quick',
    icon: 'zap',
    title: 'Orçamento rápido',
    description:
      'Para quando tem pressa: digite nome, preço por unidade e quantidade. Sem cadastro de produto.',
    bullets: ['Vários itens direto na tela', 'Imagem opcional por item'],
    iconClass: 'bg-[#fff1e3] text-warn',
  },
]

/** Pergunta, antes de criar, se o documento é padrão (catálogo) ou rápido (itens digitados). */
export function NewQuoteChooser({
  open,
  onChoose,
  onClose,
}: {
  open: boolean
  onChoose: (mode: NewQuoteMode) => void
  onClose: () => void
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Que tipo de orçamento?" placement="center" fit>
      <p className="mb-4 text-sm text-muted">
        Vale para orçamentos e pedidos. Você escolhe o cliente na próxima tela.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {OPTIONS.map((option) => (
          <button
            key={option.mode}
            type="button"
            onClick={() => onChoose(option.mode)}
            className="flex flex-col items-start gap-2 rounded-2xl border border-line-soft bg-white p-4 text-left transition-colors hover:border-mint-dark hover:bg-mint-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
          >
            <span
              className={`flex size-11 items-center justify-center rounded-xl ${option.iconClass}`}
            >
              <Icon name={option.icon} size={22} strokeWidth={2} />
            </span>
            <span className="text-[15px] font-semibold text-ink">{option.title}</span>
            <span className="text-[13px] text-muted">{option.description}</span>
            <ul className="mt-1 flex flex-col gap-1 text-xs text-muted">
              {option.bullets.map((bullet) => (
                <li key={bullet} className="flex items-center gap-1.5">
                  <Icon name="check" size={13} strokeWidth={2.4} className="text-link" />
                  {bullet}
                </li>
              ))}
            </ul>
          </button>
        ))}
      </div>
    </Sheet>
  )
}
