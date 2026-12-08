import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import './index.css'
import { AuthProvider } from './lib/auth/AuthProvider'
import { OrgProvider } from './lib/org/OrgProvider'
import { router } from './routes'

/** Depois de um deploy, a aba aberta ainda referencia os chunks antigos (que já não existem mais
 *  no servidor). Em vez de travar com "Failed to fetch dynamically imported module", recarrega a
 *  página uma vez para pegar o build atual. */
window.addEventListener('vite:preloadError', () => {
  const key = 'chunk-reload-attempted'
  if (sessionStorage.getItem(key)) return
  sessionStorage.setItem(key, '1')
  window.location.reload()
})

const queryClient = new QueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <OrgProvider>
          <RouterProvider router={router} />
        </OrgProvider>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
