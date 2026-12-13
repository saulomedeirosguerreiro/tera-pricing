import { Icon, TeraLogo } from '../../../components/icons'
import hero from '../../../assets/illustrations/warren-hansen-isometric-park.jpg'

const CHIPS = [
  'Custo real por peça',
  'Prazo de entrega',
  'Vendas e comissões',
  'Financeiro junto',
] as const

type AuthHeroProps = { title: string; subtitle: string }

/** Painel de marca do desktop: ilustração, logo, texto da tela e chips de valor. */
export function AuthHero({ title, subtitle }: AuthHeroProps) {
  return (
    <section className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[28px] bg-ink p-9 text-white xl:p-10 short:p-7 tiny:rounded-[22px] tiny:p-5">
      <img
        src={hero}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 size-full scale-[1.04] object-cover object-[50%_45%]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(180deg,rgba(10,22,51,0.78)_0%,rgba(10,22,51,0)_22%,rgba(10,22,51,0)_52%,rgba(10,22,51,0.94)_100%)]"
      />
      <div className="relative flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <TeraLogo size={40} />
          <span aria-hidden="true" className="font-display text-[28px] font-bold tracking-tight">
            tera
          </span>
        </div>
        <span className="hidden rounded-full border border-white/20 bg-ink/55 xl:inline-flex px-3 py-[7px] text-xs font-semibold text-[#e6ebf5] backdrop-blur-[10px]">
          Plataforma para impressão 3D
        </span>
      </div>
      <div className="relative flex flex-col gap-4 short:gap-2.5">
        <div className="max-w-[520px] rounded-[22px] border border-white/15 bg-ink/60 p-7 shadow-[0_24px_48px_rgba(0,0,0,0.3)] backdrop-blur-[16px] short:p-5 tiny:rounded-2xl tiny:p-4">
          <p className="mb-3 font-display text-[28px] leading-[1.1] font-bold tracking-[-0.03em] xl:text-4xl short:mb-2 short:text-[26px] tiny:text-[22px]">
            {title}
          </p>
          <p className="text-[15px] leading-relaxed text-[#d3daea] xl:text-base tiny:hidden">
            {subtitle}
          </p>
          <ul className="mt-[18px] flex flex-wrap gap-2 short:mt-3">
            {CHIPS.map((chip) => (
              <li
                key={chip}
                className="flex items-center gap-1.5 rounded-full bg-mint/15 px-2.5 py-1.5 text-xs font-semibold text-[#7af3d0]"
              >
                <Icon name="check" size={12} strokeWidth={3} />
                {chip}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-[11px] text-white/60">Ilustração: Warren Hansen / Unsplash</p>
      </div>
    </section>
  )
}

/** Hero do mobile: curto, com logo; o variant "tall" mostra também o título (como M-Login). */
export function AuthHeroMobile({ title, tall }: { title: string; tall: boolean }) {
  return (
    <div className={`relative shrink-0 overflow-hidden bg-ink ${tall ? 'h-[300px]' : 'h-36'}`}>
      <img
        src={hero}
        alt=""
        aria-hidden="true"
        className="size-full object-cover object-[50%_45%]"
      />
      <div
        aria-hidden="true"
        className={
          tall
            ? 'absolute inset-0 bg-[linear-gradient(180deg,rgba(10,22,51,0.7)_0%,rgba(10,22,51,0)_35%,rgba(10,22,51,0)_55%,rgba(10,22,51,0.85)_100%)]'
            : 'absolute inset-0 bg-[linear-gradient(180deg,rgba(10,22,51,0.75),rgba(10,22,51,0.35))]'
        }
      />
      {tall ? (
        <>
          <div className="absolute top-6 left-4 flex items-center gap-2 text-white">
            <TeraLogo size={40} />
            <span aria-hidden="true" className="font-display text-[22px] font-bold tracking-tight">
              tera
            </span>
          </div>
          <p className="absolute right-4 bottom-12 left-4 font-display text-[28px] leading-[1.15] font-bold tracking-tight text-white">
            {title}
          </p>
        </>
      ) : null}
    </div>
  )
}
