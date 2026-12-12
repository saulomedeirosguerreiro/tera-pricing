import { describe, expect, it } from 'vitest'
import { router } from './routes'

type RouteLike = { path?: string; children?: RouteLike[] }

function collectPaths(routes: RouteLike[]): string[] {
  return routes.flatMap((route) => [
    ...(route.path ? [route.path] : []),
    ...(route.children ? collectPaths(route.children) : []),
  ])
}

describe('router', () => {
  it('declara uma rota para cada tela prevista no plano de arquitetura', () => {
    const paths = collectPaths(router.routes)

    expect(paths).toEqual(
      expect.arrayContaining([
        '/',
        '/login',
        '/signup',
        '/reset-password',
        '/auth/update-password',
        '/invite/:token',
        '/onboarding',
        '/products',
        '/quotes',
        '/sales',
        '/finance',
        '/settings',
        '/perfil',
        '/termos',
        '/privacidade',
      ]),
    )
  })
})
