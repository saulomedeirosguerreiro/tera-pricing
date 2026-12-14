import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LazyMotion, MotionConfig } from 'motion/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import './index.css'
import { initAnalytics } from './lib/analytics/ga'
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

// Google Analytics: só carrega onde VITE_GA_MEASUREMENT_ID existe (Production na Vercel).
initAnalytics()

const queryClient = new QueryClient()
const loadMotionFeatures = () => import('./lib/motion/features').then((mod) => mod.default)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <OrgProvider>
          {/* Só o componente `m` entra no bundle inicial; o motor de animação vem em chunk à parte. */}
          <LazyMotion strict features={loadMotionFeatures}>
            <MotionConfig reducedMotion="user">
              <RouterProvider router={router} />
            </MotionConfig>
          </LazyMotion>
        </OrgProvider>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
