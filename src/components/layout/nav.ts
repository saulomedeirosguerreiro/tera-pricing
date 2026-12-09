import type { IconName } from '../icons'
import type { Role } from '../../lib/api/organizations'

/** `managerOnly`: só proprietário e admin veem o item (o banco também só responde a eles). */
export type NavItem = { to: string; label: string; icon: IconName; managerOnly?: boolean }

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Painel', icon: 'dashboard' },
  { to: '/products', label: 'Produtos', icon: 'box' },
  { to: '/customers', label: 'Clientes', icon: 'users' },
  { to: '/sellers', label: 'Vendedores', icon: 'badge' },
  { to: '/commissions', label: 'Comissões', icon: 'coins' },
  { to: '/quotes', label: 'Orçamentos', icon: 'file' },
  { to: '/sales', label: 'Vendas', icon: 'receipt', managerOnly: true },
  { to: '/finance', label: 'Financeiro', icon: 'wallet', managerOnly: true },
  { to: '/calculator', label: 'Prazo de entrega', icon: 'calculator' },
  { to: '/settings', label: 'Configurações', icon: 'settings' },
]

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
