import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { resetViewport, viewportMatches } from './viewport'

// O jsdom não tem matchMedia: os testes rodam como desktop largo, salvo quando chamam setViewport.
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      get matches() {
        return viewportMatches(query)
      },
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  })
}

afterEach(() => resetViewport())
