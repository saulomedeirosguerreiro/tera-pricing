import { describe, expect, it } from 'vitest'
import { notificationTime, unreadLabel } from './time'

describe('notificationTime', () => {
  const now = new Date(2026, 11, 9, 15, 0)

  it('hoje e ontem com a hora', () => {
    expect(notificationTime(new Date(2026, 11, 9, 8, 5).toISOString(), now)).toBe('Hoje, 08:05')
    expect(notificationTime(new Date(2026, 11, 8, 8, 5).toISOString(), now)).toBe('Ontem, 08:05')
  })

  it('antes disso só o dia', () => {
    expect(notificationTime(new Date(2026, 11, 5, 8, 5).toISOString(), now)).toBe('05/12')
  })
})

describe('unreadLabel', () => {
  it('limita em 9+', () => {
    expect(unreadLabel(3)).toBe('3')
    expect(unreadLabel(9)).toBe('9')
    expect(unreadLabel(10)).toBe('9+')
  })
})
