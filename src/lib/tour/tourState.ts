import type { User } from '@supabase/supabase-js'
import { supabase } from '../supabase/client'

/**
 * Situação do tour guiado de cada usuário, guardada em `user_metadata.tour` no Supabase Auth:
 * acompanha a pessoa em qualquer navegador e já chega junto com a sessão.
 */
export type TourStatus = 'pending' | 'snoozed' | 'skipped' | 'completed'

export type TourState = { status: TourStatus; at: string | null; version: number }

/** Suba quando o roteiro mudar a ponto de valer mostrar de novo a quem já viu. */
export const TOUR_VERSION = 1

/** "Agora não" adia por um dia. */
export const SNOOZE_MS = 24 * 60 * 60 * 1000

const STATUSES: TourStatus[] = ['pending', 'snoozed', 'skipped', 'completed']

export function readTour(user: Pick<User, 'user_metadata'> | null | undefined): TourState {
  const raw: unknown = user?.user_metadata?.tour
  if (raw && typeof raw === 'object') {
    const value = raw as Partial<TourState>
    if (value.status && STATUSES.includes(value.status)) {
      return {
        status: value.status,
        at: typeof value.at === 'string' ? value.at : null,
        version: typeof value.version === 'number' ? value.version : 0,
      }
    }
  }
  return { status: 'pending', at: null, version: TOUR_VERSION }
}

/** Abre a boas-vindas sozinha? Nunca vista, adiada há mais de um dia ou de um roteiro antigo. */
export function shouldOfferTour(tour: TourState, now: Date = new Date()): boolean {
  if (tour.version < TOUR_VERSION) return true
  if (tour.status === 'pending') return true
  if (tour.status === 'snoozed') {
    const at = tour.at ? Date.parse(tour.at) : NaN
    return Number.isNaN(at) || now.getTime() - at >= SNOOZE_MS
  }
  return false
}

export async function saveTour(status: TourStatus, now: Date = new Date()): Promise<void> {
  const tour: TourState = { status, at: now.toISOString(), version: TOUR_VERSION }
  const { error } = await supabase.auth.updateUser({ data: { tour } })
  if (error) throw error
}
