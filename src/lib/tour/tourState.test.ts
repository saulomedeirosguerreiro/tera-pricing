import { describe, expect, it, vi } from 'vitest'
import { readTour, saveTour, shouldOfferTour, SNOOZE_MS, TOUR_VERSION } from './tourState'

const updateUser = vi.hoisted(() => vi.fn())
vi.mock('../supabase/client', () => ({ supabase: { auth: { updateUser } } }))

const now = new Date('2026-12-14T12:00:00Z')
const user = (tour: unknown) => ({ user_metadata: { tour } })

describe('readTour', () => {
  it('trata quem nunca viu o tour como pendente', () => {
    expect(readTour(null).status).toBe('pending')
    expect(readTour({ user_metadata: {} }).status).toBe('pending')
  })

  it('ignora valores que não são um status conhecido', () => {
    expect(readTour(user({ status: 'qualquer' })).status).toBe('pending')
    expect(readTour(user('completed')).status).toBe('pending')
  })

  it('lê o status gravado', () => {
    const at = '2026-12-10T10:00:00Z'
    expect(readTour(user({ status: 'completed', at, version: TOUR_VERSION }))).toEqual({
      status: 'completed',
      at,
      version: TOUR_VERSION,
    })
  })
})

describe('shouldOfferTour', () => {
  const state = (status: string, at: string | null = now.toISOString(), version = TOUR_VERSION) =>
    readTour(user({ status, at, version }))

  it('oferece a quem nunca viu', () => {
    expect(shouldOfferTour(readTour(null), now)).toBe(true)
  })

  it('não oferece a quem concluiu ou pulou', () => {
    expect(shouldOfferTour(state('completed'), now)).toBe(false)
    expect(shouldOfferTour(state('skipped'), now)).toBe(false)
  })

  it('adiado: volta só depois de um dia', () => {
    const recent = new Date(now.getTime() - SNOOZE_MS + 60_000).toISOString()
    const old = new Date(now.getTime() - SNOOZE_MS).toISOString()
    expect(shouldOfferTour(state('snoozed', recent), now)).toBe(false)
    expect(shouldOfferTour(state('snoozed', old), now)).toBe(true)
  })

  it('oferece de novo quando o roteiro muda de versão', () => {
    expect(shouldOfferTour(state('completed', null, TOUR_VERSION - 1), now)).toBe(true)
  })
})

describe('saveTour', () => {
  it('grava o status no usuário com data e versão', async () => {
    updateUser.mockResolvedValue({ error: null })
    await saveTour('completed', now)
    expect(updateUser).toHaveBeenCalledWith({
      data: { tour: { status: 'completed', at: now.toISOString(), version: TOUR_VERSION } },
    })
  })

  it('propaga o erro do Supabase', async () => {
    updateUser.mockResolvedValue({ error: new Error('offline') })
    await expect(saveTour('skipped', now)).rejects.toThrow('offline')
  })
})
