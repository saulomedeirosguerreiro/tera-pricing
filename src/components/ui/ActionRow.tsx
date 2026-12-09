import type { ReactNode } from 'react'

const ALIGN = {
  end: 'justify-end',
  between: 'justify-between',
  start: 'justify-start',
} as const

/**
 * Linha de botões de ação (rodapé de painel, fim de formulário): 12px entre os botões e quebra de
 * linha em telas estreitas, para nada ficar colado.
 */
export function ActionRow({
  children,
  align = 'end',
  className = '',
}: {
  children: ReactNode
  align?: keyof typeof ALIGN
  className?: string
}) {
  return (
    <div className={`flex flex-wrap items-center gap-3 ${ALIGN[align]} ${className}`}>
      {children}
    </div>
  )
}
