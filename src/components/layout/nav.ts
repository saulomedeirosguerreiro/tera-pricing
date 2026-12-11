import type { IconName } from '../icons'
import type { Role } from '../../lib/api/organizations'

export type NavGroupKey = 'sales' | 'finance' | 'records' | 'settings'

/**
 * `managerOnly`: só proprietário e admin veem o item (o banco também só responde a eles).
 * `group`: a seção do menu; o Painel fica solto no topo.
 */
export type NavItem = {
  to: string
  label: string
  icon: IconName
  group?: NavGroupKey
  managerOnly?: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Painel', icon: 'dashboard' },
  { to: '/quotes', label: 'Orçamentos', icon: 'file', group: 'sales' },
  { to: '/sales', label: 'Vendas', icon: 'receipt', group: 'sales', managerOnly: true },
  { to: '/commissions', label: 'Comissões', icon: 'coins', group: 'sales' },
  { to: '/finance', label: 'Financeiro', icon: 'wallet', group: 'finance', managerOnly: true },
  { to: '/products', label: 'Produtos', icon: 'box', group: 'records' },
  { to: '/customers', label: 'Clientes', icon: 'users', group: 'records' },
  { to: '/sellers', label: 'Vendedores', icon: 'badge', group: 'records' },
  { to: '/calculator', label: 'Prazo de entrega', icon: 'calculator', group: 'settings' },
  { to: '/settings', label: 'Configurações', icon: 'settings', group: 'settings' },
]

const GROUP_LABEL: Record<NavGroupKey, string> = {
  sales: 'Vendas',
  finance: 'Financeiro',
  records: 'Cadastros',
  settings: 'Ajustes',
}

export type NavGroup = { key: NavGroupKey | 'top'; label: string | null; items: NavItem[] }

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Proprietário',
  admin: 'Admin',
  operator: 'Operador',
}

export function canSeeCosts(role: Role | undefined): boolean {
  return role === 'owner' || role === 'admin'
}

/** Itens do menu para o papel: os do financeiro só aparecem para proprietário e admin. */
export function navItemsFor(role: Role | undefined): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.managerOnly || canSeeCosts(role))
}

/** Os mesmos itens, na ordem do menu e separados por seção. Seção sem item some. */
export function navGroupsFor(role: Role | undefined): NavGroup[] {
  const items = navItemsFor(role)
  const groups: NavGroup[] = [
    { key: 'top', label: null, items: items.filter((item) => !item.group) },
    ...(Object.keys(GROUP_LABEL) as NavGroupKey[]).map((key) => ({
      key,
      label: GROUP_LABEL[key],
      items: items.filter((item) => item.group === key),
    })),
  ]
  return groups.filter((group) => group.items.length > 0)
}

export type MobileTab = { to: string; label: string; icon: IconName }

/**
 * Barra inferior do celular, em volta do botão de novo orçamento. Quem vê o financeiro tem
 * Financeiro à direita; o operador, que não vê, tem Clientes.
 */
export function mobileTabsFor(role: Role | undefined): { left: MobileTab[]; right: MobileTab[] } {
  return {
    left: [
      { to: '/', label: 'Início', icon: 'dashboard' },
      { to: '/quotes', label: 'Orçamentos', icon: 'file' },
    ],
    right: [
      canSeeCosts(role)
        ? { to: '/finance', label: 'Financeiro', icon: 'wallet' }
        : { to: '/customers', label: 'Clientes', icon: 'users' },
    ],
  }
}

/** Atalhos no topo do menu do celular: os cadastros que saíram da barra inferior. */
export const MOBILE_MENU_SHORTCUTS = ['/products', '/customers']

/** "saulo.guerreiro@x.com" -> "Saulo Guerreiro". */
export function displayNameFromEmail(email: string | undefined | null): string {
  if (!email) return 'Você'
  const local = email.split('@')[0] ?? email
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ')
}

/** Rótulo da seção atual a partir do caminho (primeiro nível). */
export function sectionFor(pathname: string): NavItem {
  if (pathname === '/') return NAV_ITEMS[0]
  return NAV_ITEMS.find((item) => item.to !== '/' && pathname.startsWith(item.to)) ?? NAV_ITEMS[0]
}
