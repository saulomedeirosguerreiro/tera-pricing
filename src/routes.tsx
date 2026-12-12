import { lazy, Suspense } from 'react'
import { createBrowserRouter } from 'react-router'
import { AppLayout } from './components/AppLayout'
import { LoadingScreen } from './components/LoadingScreen'
import AcceptInvitePage from './app/invite/AcceptInvitePage'
import LoginPage from './app/auth/login/LoginPage'
import SignupPage from './app/auth/signup/SignupPage'
import ResetPasswordPage from './app/auth/reset-password/ResetPasswordPage'
import UpdatePasswordPage from './app/auth/update-password/UpdatePasswordPage'
import OnboardingPage from './app/onboarding/OnboardingPage'
import TermsPage from './app/legal/TermsPage'
import PrivacyPage from './app/legal/PrivacyPage'
import ProfilePage from './app/profile/ProfilePage'
import BillingPage from './app/billing/BillingPage'
import ProductsPage from './app/products/ProductsPage'
import ProductFormPage from './app/products/ProductFormPage'
import CustomersPage from './app/customers/CustomersPage'
import SellersPage from './app/sellers/SellersPage'
import CommissionsPage from './app/commissions/CommissionsPage'
import QuotesPage from './app/quotes/QuotesPage'
import SalesPage from './app/sales/SalesPage'
import FinancePage from './app/finance/FinancePage'
import LeadTimeCalculatorPage from './app/calculator/LeadTimeCalculatorPage'
import SettingsPage from './app/settings/SettingsPage'
import DashboardPage from './app/dashboard/DashboardPage'
import { RequireAuth } from './lib/auth/RequireAuth'
import { RequireOrg } from './lib/org/RequireOrg'

// Lazy: QuoteFormPage pulls in @react-pdf/renderer (the PDF engine), by far the heaviest
// dependency in the app. Splitting it into its own chunk keeps every other route's bundle small;
// it only loads when someone actually opens a quote.
const QuoteFormPage = lazy(() => import('./app/quotes/QuoteFormPage'))

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/signup', element: <SignupPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/auth/update-password', element: <UpdatePasswordPage /> },
  // Public: shows the invite before login/signup (see AcceptInvitePage).
  { path: '/invite/:token', element: <AcceptInvitePage /> },
  // Public on purpose: the legal pages are linked from the login screen, from inside the app and
  // from the Stripe customer portal.
  { path: '/termos', element: <TermsPage /> },
  { path: '/privacidade', element: <PrivacyPage /> },
  {
    path: '/onboarding',
    element: (
      <RequireAuth>
        <OnboardingPage />
      </RequireAuth>
    ),
  },
  // Plans and the way back from Stripe Checkout: outside the app shell, so a company without a
  // subscription can always reach it.
  {
    path: '/billing',
    element: (
      <RequireAuth>
        <RequireOrg>
          <BillingPage />
        </RequireOrg>
      </RequireAuth>
    ),
  },
  {
    element: (
      <RequireAuth>
        <RequireOrg>
          <AppLayout />
        </RequireOrg>
      </RequireAuth>
    ),
    children: [
      { path: '/', element: <DashboardPage /> },
      { path: '/products', element: <ProductsPage /> },
      { path: '/products/new', element: <ProductFormPage /> },
      { path: '/products/:id', element: <ProductFormPage /> },
      { path: '/customers', element: <CustomersPage /> },
      { path: '/sellers', element: <SellersPage /> },
      { path: '/commissions', element: <CommissionsPage /> },
      { path: '/quotes', element: <QuotesPage /> },
      {
        path: '/quotes/new',
        element: (
          <Suspense fallback={<LoadingScreen />}>
            <QuoteFormPage />
          </Suspense>
        ),
      },
      {
        path: '/quotes/:id',
        element: (
          <Suspense fallback={<LoadingScreen />}>
            <QuoteFormPage />
          </Suspense>
        ),
      },
      { path: '/sales', element: <SalesPage /> },
      { path: '/finance', element: <FinancePage /> },
      { path: '/calculator', element: <LeadTimeCalculatorPage /> },
      { path: '/settings', element: <SettingsPage /> },
      { path: '/perfil', element: <ProfilePage /> },
    ],
  },
])
