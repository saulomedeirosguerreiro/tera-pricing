import { createBrowserRouter } from 'react-router'
import LoginPage from './app/auth/login/LoginPage'
import SignupPage from './app/auth/signup/SignupPage'
import ResetPasswordPage from './app/auth/reset-password/ResetPasswordPage'
import OnboardingPage from './app/onboarding/OnboardingPage'
import ProductsPage from './app/products/ProductsPage'
import QuotesPage from './app/quotes/QuotesPage'
import SettingsPage from './app/settings/SettingsPage'
import DashboardPage from './app/dashboard/DashboardPage'

export const router = createBrowserRouter([
  { path: '/', element: <DashboardPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/signup', element: <SignupPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/onboarding', element: <OnboardingPage /> },
  { path: '/products', element: <ProductsPage /> },
  { path: '/quotes', element: <QuotesPage /> },
  { path: '/settings', element: <SettingsPage /> },
])
