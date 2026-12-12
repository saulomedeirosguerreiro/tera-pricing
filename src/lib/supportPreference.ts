import { useSyncExternalStore } from 'react'

const KEY = 'tera:supportHidden'
const EVENT = 'tera:support-pref'

/** Quem escondeu a bolha de atendimento não quer vê-la de novo neste navegador. */
export function isSupportHidden(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function setSupportHidden(hidden: boolean): void {
  try {
    localStorage.setItem(KEY, hidden ? '1' : '0')
  } catch {
    // Navegação privada ou armazenamento bloqueado: a preferência vale só para esta sessão.
  }
  window.dispatchEvent(new Event(EVENT))
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  // Outra aba mudou a preferência.
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

/** Acompanha a preferência: a bolha e o ajuste no perfil ficam sempre em sincronia. */
export function useSupportHidden(): boolean {
  return useSyncExternalStore(subscribe, isSupportHidden, () => false)
}
