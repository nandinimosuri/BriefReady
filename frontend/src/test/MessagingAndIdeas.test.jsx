import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import MessagesPage from '../pages/MessagesPage'
import IdeasPage from '../pages/IdeasPage'
import DashboardPage from '../pages/DashboardPage'
import * as AuthContextModule from '../context/AuthContext'
import { dashboardAPI, ideasAPI, messagesAPI, projectsAPI } from '../services/api'

vi.mock('../hooks/useAutoRefreshOnFocus', () => ({
  useAutoRefreshOnFocus: vi.fn(),
}))

vi.mock('../hooks/useRealtimeSync', () => ({
  useRealtimeSync: vi.fn(),
}))

vi.mock('../services/api', () => ({
  messagesAPI: {
    inbox: vi.fn(),
    listByProject: vi.fn(),
    send: vi.fn(),
    markRead: vi.fn(),
    downloadAttachment: vi.fn(),
  },
  ideasAPI: {
    listByProject: vi.fn(),
    create: vi.fn(),
    decide: vi.fn(),
  },
  projectsAPI: {
    list: vi.fn(),
  },
  dashboardAPI: {
    getStats: vi.fn(),
  },
}))

const FREELANCER_USER = { id: 'fl-1', name: 'Maya Dev', email: 'maya@dev.com', role: 'freelancer' }
const CLIENT_USER = { id: 'cl-1', name: 'Rohan Client', email: 'rohan@client.com', role: 'client' }

describe('Two-Way Messaging, Idea Suggestions & Dashboard Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
  })

  it('renders MessagesPage chat thread, validates empty send, and sends a new message', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({ user: CLIENT_USER })
    messagesAPI.inbox.mockResolvedValue({
      total_unread_messages: 1,
      conversations: [
        {
          project_id: 'proj-1',
          project_name: 'E-Commerce Site',
          counterpart_name: 'Maya Dev',
          counterpart_role: 'freelancer',
          last_message_preview: 'Hi Rohan, specs ready.',
          last_message_sender: 'Maya Dev',
          unread_count: 1,
        },
      ],
    })
    messagesAPI.listByProject.mockResolvedValue({
      project_id: 'proj-1',
      project_name: 'E-Commerce Site',
      counterpart_name: 'Maya Dev',
      counterpart_role: 'freelancer',
      unread_count: 0,
      messages: [
        {
          id: 'm1',
          project_id: 'proj-1',
          sender_id: 'fl-1',
          sender_name: 'Maya Dev',
          sender_role: 'freelancer',
          content: 'Hi Rohan, specs ready.',
          attachments: [],
          read_by: ['fl-1', 'cl-1'],
          created_at: '2026-12-11T05:00:00Z',
        },
      ],
    })
    messagesAPI.send.mockResolvedValue({ id: 'm2' })

    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <MessagesPage />
      </MemoryRouter>
    )

    expect(await screen.findByText('Hi Rohan, specs ready.')).toBeInTheDocument()

    // Empty message submission blocked with accessible alert
    await user.click(screen.getByRole('button', { name: /^send$/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/enter a message or attach/i)
    expect(messagesAPI.send).not.toHaveBeenCalled()

    // Send real message
    await user.type(screen.getByLabelText(/message text/i), 'Approved, let us begin!')
    await user.click(screen.getByRole('button', { name: /^send$/i }))

    await waitFor(() => {
      expect(messagesAPI.send).toHaveBeenCalledWith('proj-1', {
        content: 'Approved, let us begin!',
        attachments: [],
      })
    })
  })

  it('allows submitting an Idea and enforces receiver-only Approve / Reject actions on IdeasPage', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({ user: CLIENT_USER })
    projectsAPI.list.mockResolvedValue([
      { id: 'proj-1', name: 'E-Commerce Site', client_name: 'Rohan Client', freelancer_name: 'Maya Dev', status: 'active' },
    ])
    ideasAPI.listByProject.mockResolvedValue([
      {
        id: 'idea-1',
        project_id: 'proj-1',
        project_name: 'E-Commerce Site',
        title: 'Dark Mode Toggle',
        description: 'Support theme switcher across storefront.',
        status: 'Pending',
        submitted_by_id: 'fl-1',
        submitted_by_name: 'Maya Dev',
        submitted_by_role: 'freelancer',
        target_role: 'client',
        created_at: '2026-12-11T05:00:00Z',
      },
      {
        id: 'idea-2',
        project_id: 'proj-1',
        project_name: 'E-Commerce Site',
        title: 'Client Invoice Export',
        description: 'PDF receipt per order.',
        status: 'Pending',
        submitted_by_id: 'cl-1',
        submitted_by_name: 'Rohan Client',
        submitted_by_role: 'client',
        target_role: 'freelancer',
        created_at: '2026-12-11T05:05:00Z',
      },
    ])
    ideasAPI.create.mockResolvedValue({ id: 'idea-3' })
    ideasAPI.decide.mockResolvedValue({ id: 'idea-1', status: 'Approved' })

    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <IdeasPage />
      </MemoryRouter>
    )

    expect(await screen.findByText('Dark Mode Toggle')).toBeInTheDocument()
    // Client IS receiver of idea-1 -> Approve/Reject rendered once; NOT receiver of idea-2 -> Awaiting freelancer review
    expect(screen.getAllByRole('button', { name: /^approve$/i })).toHaveLength(1)
    expect(screen.getByText(/awaiting freelancer review/i)).toBeInTheDocument()

    // Approve idea-1
    await user.click(screen.getByRole('button', { name: /^approve$/i }))
    await user.click(screen.getByRole('button', { name: /confirm approved/i }))
    await waitFor(() => {
      expect(ideasAPI.decide).toHaveBeenCalledWith('proj-1', 'idea-1', {
        decision: 'Approved',
        decision_note: '',
      })
    })

    // Suggest new idea with validation check
    await user.click(screen.getByRole('button', { name: /suggest new idea/i }))
    await user.click(screen.getByRole('button', { name: /submit idea/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/at least 2 characters/i)

    await user.type(screen.getByLabelText(/idea title/i), 'Loyalty Points')
    await user.type(screen.getByLabelText(/description/i), 'Reward repeat orders with points.')
    await user.click(screen.getByRole('button', { name: /submit idea/i }))

    await waitFor(() => {
      expect(ideasAPI.create).toHaveBeenCalledWith('proj-1', {
        title: 'Loyalty Points',
        description: 'Reward repeat orders with points.',
      })
    })
  })

  it('displays Messages and Idea Suggestions sections with unread/pending counts on DashboardPage', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({ user: FREELANCER_USER })
    dashboardAPI.getStats.mockResolvedValue({
      kpis: { unread_messages: 3, pending_ideas: 2, unread_notifications: 1 },
      charts: { project_status: [], proposal_status: [] },
      recent_requests: [],
      recent_projects: [],
      recent_activities: [],
      recent_notifications: [],
      recent_messages: [
        {
          id: 'm9',
          project_id: 'proj-1',
          project_name: 'E-Commerce Site',
          sender_id: 'cl-1',
          sender_name: 'Rohan Client',
          content: 'Checking on milestone 2.',
          is_read_by_me: false,
          created_at: '2026-12-11T05:10:00Z',
        },
      ],
      recent_ideas: [
        {
          id: 'idea-9',
          project_id: 'proj-1',
          project_name: 'E-Commerce Site',
          title: 'Express Shipping Option',
          status: 'Pending',
          submitted_by_name: 'Rohan Client',
          submitted_by_role: 'client',
        },
      ],
    })

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    )

    expect(await screen.findByText('3 unread')).toBeInTheDocument()
    expect(screen.getByText('2 pending')).toBeInTheDocument()
    expect(screen.getByText('Checking on milestone 2.')).toBeInTheDocument()
    expect(screen.getByText('Express Shipping Option')).toBeInTheDocument()
  })
})
