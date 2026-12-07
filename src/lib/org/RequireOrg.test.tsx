import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { forgetInvite, rememberInvite } from '../api/members'
import { RequireOrg } from './RequireOrg'

const org = vi.hoisted(() => ({ memberships: [] as unknown[] }))
vi.mock('./OrgProvider', () => ({
  useOrg: () => ({ memberships: org.memberships, loading: false }),
}))

function renderAt() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route
          path="/"
          element={
            <RequireOrg>
              <p>app</p>
            </RequireOrg>
          }
        />
        <Route path="/onboarding" element={<p>onboarding</p>} />
        <Route path="/invite/:token" element={<p>convite</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

afterEach(() => {
  cleanup()
  forgetInvite()
  org.memberships = []
})

describe('RequireOrg', () => {
  it('sem empresa e sem convite → onboarding', () => {
    renderAt()
    expect(screen.getByText('onboarding')).toBeInTheDocument()
  })

  it('sem empresa com convite guardado → volta ao convite, não cria empresa', () => {
    rememberInvite('tok')
    renderAt()
    expect(screen.getByText('convite')).toBeInTheDocument()
  })

  it('com empresa → app', () => {
    org.memberships = [{ organizationId: 'o1' }]
    rememberInvite('tok')
    renderAt()
    expect(screen.getByText('app')).toBeInTheDocument()
  })
})
