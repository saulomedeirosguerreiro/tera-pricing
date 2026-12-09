const TIME = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })
const DAY = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' })

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

/** "Hoje, 08:05", "Ontem, 08:05" ou "05/12" — quando a notificação chegou. */
export function notificationTime(createdAt: string, now: Date = new Date()): string {
  const date = new Date(createdAt)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (dayKey(date) === dayKey(now)) return `Hoje, ${TIME.format(date)}`
  if (dayKey(date) === dayKey(yesterday)) return `Ontem, ${TIME.format(date)}`
  return DAY.format(date)
}

/** Texto do contador: "9+" acima de nove. */
export function unreadLabel(count: number): string {
  return count > 9 ? '9+' : String(count)
}
