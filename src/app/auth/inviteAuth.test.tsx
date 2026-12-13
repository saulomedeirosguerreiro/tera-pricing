import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LoginPage from './login/LoginPage'
import SignupPage from './signup/SignupPage'

const api = vi.hoisted(() => ({
  peekInvitation: vi.fn(),
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
}))
vi.mock('../../lib/supabase/client', () => ({
  supabase: { auth: { signUp: api.signUp, signInWithPassword: api.signInWithPassword } },
}))
vi.mock('../../lib/api/members', async (orig) => ({
  ...(await orig<object>()),
  peekInvitation: api.peekInvitation,
}))

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/invite/:token" element={<p>tela do convite</p>} />
          <Route path="/" element={<p>início</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  api.peekInvitation.mockResolvedValue({
    orgName: 'Tera 3D',
    email: 'ana@x.com',
    role: 'operator',
    status: 'valid',
  })
  api.signUp.mockResolvedValue({ data: { session: { user: {} } }, error: null })
  api.signInWithPassword.mockResolvedValue({ error: null })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('cadastro com convite', () => {
  // Prazo maior: digitação + navegação estouravam os 5 s padrão com a máquina ocupada.
  it(
    'e-mail do convite travado, título da empresa e volta para o convite',
    { timeout: 15_000 },
    async () => {
      renderAt('/signup?invite=tok')
      expect(await screen.findByText('Criar conta para entrar na Tera 3D')).toBeInTheDocument()
      const email = screen.getByLabelText('E-mail')
      await waitFor(() => expect(email).toHaveValue('ana@x.com'))
      expect(email).toHaveAttribute('readonly')
      expect(screen.queryByText(/Você será o proprietário/)).not.toBeInTheDocument()

      await userEvent.type(screen.getByLabelText('Senha'), 'Segura#2026')
      await userEvent.type(screen.getByLabelText('Confirmar senha'), 'Segura#2026')
      await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))

      await waitFor(() => expect(screen.getByText('tela do convite')).toBeInTheDocument())
      // Sem confirmação de e-mail não há link para redirecionar: o signUp já devolve sessão.
      expect(api.signUp).toHaveBeenCalledWith({
        email: 'ana@x.com',
        password: 'Segura#2026',
      })
    },
  )

  it('conta já existente oferece entrar com o convite', async () => {
    api.signUp.mockResolvedValue({
      data: { session: null },
      error: new Error('User already registered'),
    })
    renderAt('/signup?invite=tok')
    await waitFor(() => expect(screen.getByLabelText('E-mail')).toHaveValue('ana@x.com'))
    await userEvent.type(screen.getByLabelText('Senha'), 'Segura#2026')
    await userEvent.type(screen.getByLabelText('Confirmar senha'), 'Segura#2026')
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
    const link = await screen.findByRole('link', { name: 'Entrar com esse e-mail' })
    expect(link).toHaveAttribute('href', '/login?invite=tok')
    expect(screen.getByRole('link', { name: 'Recuperar acesso' })).toHaveAttribute(
      'href',
      '/reset-password',
    )
    expect(
      screen.getByText(/Se você já tem uma conta, entre ou recupere seu acesso/),
    ).toBeInTheDocument()
  })

  it('sem convite: cadastro normal (proprietário)', async () => {
    renderAt('/signup')
    expect(await screen.findByText(/Você será o proprietário/)).toBeInTheDocument()
    expect(screen.getByLabelText('E-mail')).not.toHaveAttribute('readonly')
  })
})

describe('login com convite', () => {
  it('preenche o e-mail e volta para o convite depois de entrar', async () => {
    renderAt('/login?invite=tok')
    expect(await screen.findByText('Entrar para aceitar o convite')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('E-mail')).toHaveValue('ana@x.com'))
    await userEvent.type(screen.getByLabelText('Senha'), 'qualquer')
    await userEvent.click(screen.getByRole('button', { name: /Entrar/ }))
    await waitFor(() => expect(screen.getByText('tela do convite')).toBeInTheDocument())
  })

  it('quem ainda não tem conta vê o caminho do cadastro, com o convite junto', async () => {
    renderAt('/login?invite=tok')
    const criar = await screen.findByRole('link', { name: 'Criar conta grátis' })
    expect(criar).toHaveAttribute('href', '/signup?invite=tok')
  })

  it('quem travou para entrar acha o atendimento sem procurar no rodapé', () => {
    renderAt('/login')
    const bolha = screen.getByRole('link', { name: 'Falar com o atendimento no WhatsApp' })
    expect(bolha).toHaveAttribute('href', expect.stringContaining('wa.me/5585991041549'))
  })
})
