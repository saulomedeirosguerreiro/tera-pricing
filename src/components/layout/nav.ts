import type { IconName } from '../icons'
import type { Role } from '../../lib/api/organizations'

export type NavItem = { to: string; label: string; icon: IconName }

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Painel', icon: 'dashboard' },
  { to: '/products', label: 'Produtos', icon: 'box' },
  { to: '/customers', label: 'Clientes', icon: 'users' },
  { to: '/sellers', label: 'Vendedores', icon: 'badge' },
  { to: '/commissions', label: 'Comissões', icon: 'coins' },
  { to: '/quotes', label: 'Orçamentos', icon: 'file' },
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
