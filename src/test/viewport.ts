let width = 1440

/** Largura simulada da janela para `matchMedia` nos testes (o jsdom não aplica CSS). */
export function setViewport(px: number) {
  width = px
}

export function resetViewport() {
  width = 1440
}

export function viewportMatches(query: string): boolean {
  const min = /min-width:\s*(\d+)px/.exec(query)
  const max = /max-width:\s*(\d+)px/.exec(query)
  if (min && width < Number(min[1])) return false
  if (max && width > Number(max[1])) return false
  return true
}
