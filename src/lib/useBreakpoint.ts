import { useSyncExternalStore } from 'react'

/** true quando a janela tem pelo menos `px` de largura. Fora do navegador assume desktop. */
export function useMinWidth(px: number): boolean {
  const query = `(min-width: ${px}px)`
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query)
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
    () => true,
  )
}

/** A partir de `sm` (640px): painéis deixam de ser bottom sheet. */
export function useIsTablet(): boolean {
  return useMinWidth(640)
}

/** A partir de `lg` (1024px): entra a barra lateral. */
export function useIsDesktop(): boolean {
  return useMinWidth(1024)
}

/** A partir de `xl` (1280px): as listas viram tabelas. Abaixo disso, cards. */
export function useIsWide(): boolean {
  return useMinWidth(1280)
}
