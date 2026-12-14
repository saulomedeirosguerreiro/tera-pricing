import { Button } from '../Button'
import { Icon, TeraLogo, type IconName } from '../icons'
import { Sheet } from '../ui/Sheet'

const HIGHLIGHTS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'calculator',
    title: 'Preço pelo custo real',
    text: 'Filamento, energia, máquina e mão de obra entram na conta de cada peça.',
  },
  {
    icon: 'file',
    title: 'Orçamento com a sua marca',
    text: 'Monte o orçamento em minutos e envie o PDF pronto para o cliente.',
  },
  {
    icon: 'wallet',
    title: 'Vendas, comissões e financeiro',
    text: 'Do orçamento aprovado ao dinheiro no caixa, tudo no mesmo lugar.',
  },
]

/** Tela de boas-vindas: apresenta o Tera e deixa começar, adiar ou pular o tour. */
export function TourWelcome({
  open,
  stepCount,
  onStart,
  onLater,
  onSkip,
}: {
  open: boolean
  stepCount: number
  onStart: () => void
  onLater: () => void
  onSkip: () => void
}) {
  return (
    <Sheet open={open} onClose={onLater} title="Boas-vindas ao Tera" placement="center" fit>
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-3.5">
          <span className="rounded-[14px] bg-ink p-1.5">
            <TeraLogo size={44} />
          </span>
          <div>
            <h3 className="font-display text-[22px] leading-tight font-bold tracking-tight">
              Que bom ter você aqui!
            </h3>
            <p className="mt-1 text-sm text-muted">
              O Tera ajuda quem trabalha com impressão 3D a cobrar o preço certo.
            </p>
          </div>
        </div>

        <ul className="flex flex-col gap-3">
          {HIGHLIGHTS.map((item) => (
            <li key={item.title} className="flex gap-3">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-mint-soft text-link"
              >
                <Icon name={item.icon} size={18} />
              </span>
              <span className="text-sm">
                <span className="block font-semibold text-ink">{item.title}</span>
                <span className="text-muted">{item.text}</span>
              </span>
            </li>
          ))}
        </ul>

        <p className="rounded-xl bg-subtle px-4 py-3 text-sm text-label">
          Quer um tour rápido? São {stepCount} passos, cerca de 1 minuto. Você pode refazer quando
          quiser em <strong>Meu perfil</strong>.
        </p>

        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button size="lg" className="w-full sm:flex-1" onClick={onStart}>
            <Icon name="compass" size={18} strokeWidth={2} />
            Começar tour
          </Button>
          <Button variant="secondary" size="lg" className="w-full sm:w-auto" onClick={onLater}>
            Agora não
          </Button>
        </div>
        <Button variant="plain" size="sm" className="self-center" onClick={onSkip}>
          Pular, já conheço o Tera
        </Button>
      </div>
    </Sheet>
  )
}
