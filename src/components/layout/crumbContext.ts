import { createContext, useContext, useEffect } from 'react'

export type CrumbContextValue = { crumb: string | null; setCrumb: (crumb: string | null) => void }

export const CrumbContext = createContext<CrumbContextValue>({ crumb: null, setCrumb: () => {} })

export function useCrumbValue() {
  return useContext(CrumbContext).crumb
}

/** Telas de detalhe chamam isto para o breadcrumb mostrar "Produtos / <nome>". */
export function usePageCrumb(crumb: string | null | undefined) {
  const { setCrumb } = useContext(CrumbContext)
  useEffect(() => {
    setCrumb(crumb ?? null)
    return () => setCrumb(null)
  }, [crumb, setCrumb])
}
