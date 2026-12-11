import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ProtectedRoute from '../components/layout/ProtectedRoute'
import AppLayout from '../components/layout/AppLayout'
import * as AuthContextModule from '../context/AuthContext'

vi.mock('../context/WebSocketContext', () => ({
  useWebSocket: () => ({ wsStatus: 'connected', subscribe: () => () => {} }),
}))

vi.mock('../services/api', () => ({
  notificationsAPI: {
    list: vi.fn().mockResolvedValue({ items: [], unread_count: 2 }),
    markRead: vi.fn().mockResolvedValue({}),
    markAllRead: vi.fn().mockResolvedValue({}),
  },
  messagesAPI: {
    inbox: vi.fn().mockResolvedValue({ total_unread_messages: 1, conversations: [] }),
  },
}))

function renderWithAuthRoute(authState, initialPath) {
  vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
    user: authState.user,
    loading: Boolean(authState.loading),
    logout: vi.fn(),
  })

  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/login" element={<div>Login Page</div>} />
        <Route path="/dashboard" element={<div>Dashboard Page</div>} />
        <Route
          path="/find-freelancers"
          element={
            <ProtectedRoute allowedRoles={['client']}>
              <div>Client Find Freelancers Page</div>
            </ProtectedRoute>
          }
        />
        <Route
          path="/freelancer/requests"
          element={
            <ProtectedRoute allowedRoles={['freelancer']}>
              <div>Freelancer Requests Page</div>
            </ProtectedRoute>
          }
        />
        <Route
          path="/app"
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<div>Workspace Body</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  )
}

describe('Role Guards & Role-Based UI Rendering', () => {
  it('redirects unauthenticated users to /login', () => {
    renderWithAuthRoute({ user: null, loading: false }, '/find-freelancers')
    expect(screen.getByText('Login Page')).toBeInTheDocument()
  })

  it('shows loading spinner without redirecting while auth session initializes', () => {
    const { container } = renderWithAuthRoute({ user: null, loading: true }, '/find-freelancers')
    expect(screen.queryByText('Login Page')).not.toBeInTheDocument()
    expect(container.querySelector('.animate-spin')).toBeInTheDocument()
  })

  it('allows client user into client-only route and blocks freelancer-only route', () => {
    renderWithAuthRoute(
      { user: { id: 'c1', name: 'Rohan', email: 'rohan@client.com', role: 'client' } },
      '/find-freelancers'
    )
    expect(screen.getByText('Client Find Freelancers Page')).toBeInTheDocument()

    renderWithAuthRoute(
      { user: { id: 'c1', name: 'Rohan', email: 'rohan@client.com', role: 'client' } },
      '/freelancer/requests'
    )
    expect(screen.getByText('Dashboard Page')).toBeInTheDocument()
    expect(screen.queryByText('Freelancer Requests Page')).not.toBeInTheDocument()
  })

  it('allows freelancer user (case-insensitive) into freelancer route and blocks client route', () => {
    renderWithAuthRoute(
      { user: { id: 'f1', name: 'Maya', email: 'maya@dev.com', role: 'Freelancer' } },
      '/freelancer/requests'
    )
    expect(screen.getByText('Freelancer Requests Page')).toBeInTheDocument()

    renderWithAuthRoute(
      { user: { id: 'f1', name: 'Maya', email: 'maya@dev.com', role: 'FREELANCER' } },
      '/find-freelancers'
    )
    expect(screen.getByText('Dashboard Page')).toBeInTheDocument()
    expect(screen.queryByText('Client Find Freelancers Page')).not.toBeInTheDocument()
  })

  it('renders role-specific navigation & accessible controls for Client vs Freelancer in AppLayout', async () => {
    renderWithAuthRoute(
      { user: { id: 'c1', name: 'Rohan', email: 'rohan@client.com', role: 'client' } },
      '/app'
    )
    expect(screen.getByText('Client Account')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /find freelancers/i })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /ai brief generator/i })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /skip to main content/i })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /notifications/i })).toHaveAttribute('aria-haspopup', 'true')

    cleanup()

    renderWithAuthRoute(
      { user: { id: 'f1', name: 'Maya', email: 'maya@dev.com', role: 'freelancer' } },
      '/app'
    )
    expect(screen.getByText('Freelancer Account')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /ai brief generator/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /feature proposals/i })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /find freelancers/i })).not.toBeInTheDocument()
    await screen.findByRole('button', { name: /notifications/i })
  })
})
