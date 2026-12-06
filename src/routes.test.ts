import { describe, expect, it } from 'vitest'
import { router } from './routes'

describe('router', () => {
  it('declara uma rota para cada tela prevista no plano de arquitetura', () => {
    const paths = router.routes.map((route) => route.path)

    expect(paths).toEqual(
      expect.arrayContaining([
        '/',
        '/login',
        '/signup',
        '/reset-password',
        '/onboarding',
        '/products',
        '/quotes',
        '/settings',
      ]),
    )
  })
})
