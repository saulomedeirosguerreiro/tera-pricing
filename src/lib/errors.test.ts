import { describe, expect, it } from 'vitest'
import { friendlyError } from './errors'

describe('friendlyError', () => {
  it('translates a known Supabase Auth message', () => {
    expect(friendlyError(new Error('Invalid login credentials'), 'fallback')).toBe(
      'E-mail ou senha incorretos.',
    )
  })

  it('translates a known RPC exception message', () => {
    expect(friendlyError(new Error('invitation already used'), 'fallback')).toBe(
      'Esse convite não é mais válido.',
    )
  })

  it('keeps the detail captured by the pattern (the closed day)', () => {
    expect(friendlyError(new Error('cash day 07/12/2026 is closed'), 'x')).toBe(
      'O caixa de 07/12/2026 está fechado. Reabra o dia para alterar.',
    )
  })

  it('falls back to the caller message for an unrecognized error, never showing raw English', () => {
    expect(
      friendlyError(
        new Error('duplicate key value violates unique constraint'),
        'Não foi possível salvar.',
      ),
    ).toBe('Não foi possível salvar.')
  })

  it('falls back for a non-Error value', () => {
    expect(friendlyError('plain string', 'fallback')).toBe('fallback')
  })
})
