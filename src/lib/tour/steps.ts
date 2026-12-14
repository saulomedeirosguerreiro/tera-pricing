import type { Role } from '../api/organizations'
import { canSeeCosts } from '../../components/layout/nav'

export type TourLayout = 'desktop' | 'mobile'

type Placement = 'top' | 'bottom' | 'left' | 'right' | 'bottom-start' | 'bottom-end' | 'center'

/**
 * Um passo do tour. `target` é o valor de um atributo `data-tour` na tela; `route` é a página
 * que precisa estar aberta para o passo aparecer.
 */
export type TourStepDef = {
  id: string
  route: string
  target: string
  title: string
  body: string
  placement: Placement
  /** Só proprietário e admin veem (o mesmo corte do menu). */
  managerOnly?: boolean
}

/** Seletor CSS de um alvo do tour. */
export const tourTarget = (name: string) => `[data-tour="${name}"]`

const PAGE_STEPS: TourStepDef[] = [
  {
    id: 'quotes',
    route: '/quotes',
    target: 'page-header',
    title: 'Orçamentos',
    body: 'Todos os orçamentos da empresa: rascunhos, enviados, aprovados. Daqui sai o PDF com a sua marca e, aprovado, ele vira venda.',
    placement: 'bottom-start',
  },
  {
    id: 'products',
    route: '/products',
    target: 'page-header',
    title: 'Produtos',
    body: 'Cadastre peças com filamento, tempo de impressão e acessórios. O Tera calcula o custo real e sugere o preço de venda.',
    placement: 'bottom-start',
  },
  {
    id: 'customers',
    route: '/customers',
    target: 'page-header',
    title: 'Clientes e vendedores',
    body: 'Seus clientes ficam salvos para os próximos orçamentos. Em Vendedores você define quem vende e a comissão de cada um.',
    placement: 'bottom-start',
  },
  {
    id: 'finance',
    route: '/finance',
    target: 'page-header',
    title: 'Financeiro',
    body: 'Contas a pagar e a receber, fechamento de caixa e lembretes de vencimento. As vendas aprovadas entram aqui sozinhas.',
    placement: 'bottom-start',
    managerOnly: true,
  },
  {
    id: 'settings',
    route: '/settings',
    target: 'page-header',
    title: 'Configurações',
    body: 'Ajuste o modelo de operação (impressoras, energia, mão de obra, margem), a sua marca e a equipe. É isso que deixa o preço certo.',
    placement: 'bottom-start',
  },
]

const DESKTOP_STEPS: TourStepDef[] = [
  {
    id: 'sidebar',
    route: '/',
    target: 'sidebar',
    title: 'Seu menu',
    body: 'Tudo do Tera fica aqui, separado por vendas, financeiro, cadastros e ajustes. Dá para recolher o menu na seta ao lado.',
    placement: 'right',
  },
  {
    id: 'account',
    route: '/',
    target: 'account',
    title: 'Sua conta e empresa',
    body: 'Clique aqui para ver seu perfil, trocar de empresa, falar com o atendimento ou sair.',
    placement: 'right',
  },
  {
    id: 'dashboard',
    route: '/',
    target: 'dashboard-kpis',
    title: 'Painel',
    body: 'O resumo do mês: quanto você orçou, vendeu e recebeu. É a primeira tela sempre que você entra.',
    placement: 'bottom',
  },
  {
    id: 'new-quote',
    route: '/',
    target: 'new-quote',
    title: 'Novo orçamento',
    body: 'Comece um orçamento de qualquer tela. O rápido é para itens digitados na hora, sem usar o catálogo.',
    placement: 'bottom-end',
  },
  ...PAGE_STEPS,
  {
    id: 'search',
    route: '/settings',
    target: 'search',
    title: 'Busca rápida',
    body: 'Ache produtos, clientes e orçamentos em segundos. Atalho: Ctrl K. Pronto, agora é com você!',
    placement: 'bottom',
  },
]

const MOBILE_STEPS: TourStepDef[] = [
  {
    id: 'tabbar',
    route: '/',
    target: 'tabbar',
    title: 'Seu menu',
    body: 'As telas mais usadas ficam nesta barra: Início, Orçamentos e mais.',
    placement: 'top',
  },
  {
    id: 'new-quote',
    route: '/',
    target: 'new-quote-mobile',
    title: 'Novo orçamento',
    body: 'Comece um orçamento de qualquer tela por este botão.',
    placement: 'top',
  },
  {
    id: 'dashboard',
    route: '/',
    target: 'dashboard-kpis',
    title: 'Painel',
    body: 'O resumo do mês: quanto você orçou, vendeu e recebeu.',
    placement: 'bottom',
  },
  ...PAGE_STEPS.map((step) => ({ ...step, placement: 'bottom' as const })),
  {
    id: 'menu',
    route: '/settings',
    target: 'menu-button',
    title: 'Menu completo',
    body: 'Aqui ficam as outras telas, a busca, as notificações e a sua conta. Pronto, agora é com você!',
    placement: 'top',
  },
]

/** O roteiro de quem está logado: sem as telas que o papel não vê. */
export function tourStepsFor(role: Role | undefined, layout: TourLayout): TourStepDef[] {
  const steps = layout === 'desktop' ? DESKTOP_STEPS : MOBILE_STEPS
  const manager = canSeeCosts(role)
  return steps.filter((step) => !step.managerOnly || manager)
}
