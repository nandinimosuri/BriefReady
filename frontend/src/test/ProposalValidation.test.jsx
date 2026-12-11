import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { validateProposalForm } from '../utils/scopeImpact'
import ProposalsPage from '../pages/ProposalsPage'
import { proposalsAPI, projectsAPI } from '../services/api'

vi.mock('../hooks/useAutoRefreshOnFocus', () => ({
  useAutoRefreshOnFocus: vi.fn(),
}))

vi.mock('../hooks/useRealtimeSync', () => ({
  useRealtimeSync: vi.fn(),
}))

vi.mock('../services/api', () => ({
  projectsAPI: {
    list: vi.fn(),
  },
  proposalsAPI: {
    listAll: vi.fn(),
    listByProject: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    submit: vi.fn(),
  },
}))

const SAMPLE_PROJECT = {
  id: 'proj-101',
  name: 'E-Commerce Portal',
  currency: '₹',
  budget: 60000,
  duration_days: 30,
  deadline: '2026-12-30',
}

describe('Proposal Validation (Domain + Form UI)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    projectsAPI.list.mockResolvedValue([SAMPLE_PROJECT])
    proposalsAPI.listAll.mockResolvedValue([])
    proposalsAPI.create.mockResolvedValue({ id: 'prop-new' })
  })

  it('validates missing, boundary, negative, and valid proposal payloads cleanly', () => {
    expect(validateProposalForm({ title: 'OK' }, '')).toMatchObject({
      valid: false,
      message: 'Please select a project first.',
    })

    expect(
      validateProposalForm(
        {
          title: 'A',
          description: 'Valid feature details',
          reason: 'Requested by client',
          client_benefits: 'Faster sales conversion',
          estimated_days: 2,
          estimated_cost: 5000,
        },
        'proj-101'
      )
    ).toMatchObject({ valid: false, fieldErrors: { title: expect.any(String) } })

    expect(
      validateProposalForm(
        {
          title: 'Payment Integration',
          description: 'Tiny',
          reason: 'No',
          client_benefits: 'No',
          estimated_days: -1,
          estimated_cost: -250,
        },
        'proj-101'
      )
    ).toMatchObject({
      valid: false,
      fieldErrors: {
        description: expect.any(String),
        reason: expect.any(String),
        client_benefits: expect.any(String),
        estimated_days: expect.any(String),
        estimated_cost: expect.any(String),
      },
    })

    // Boundary > 365 days rejected; 0 and 365 accepted
    expect(
      validateProposalForm(
        {
          title: 'Stripe Sync',
          description: 'Full Stripe checkout webhook handling',
          reason: 'Client requested Stripe support',
          client_benefits: 'Enables international cards',
          estimated_days: 366,
          estimated_cost: 0,
        },
        'proj-101'
      ).valid
    ).toBe(false)

    expect(
      validateProposalForm(
        {
          title: 'UI',
          description: 'Clean 5+ chars description',
          reason: 'Ask',
          client_benefits: 'ROI',
          estimated_days: 0,
          estimated_cost: 0,
        },
        'proj-101'
      ).valid
    ).toBe(true)

    expect(
      validateProposalForm(
        {
          title: 'Enterprise Suite',
          description: 'Multi-region enterprise deployment support',
          reason: 'Scale requirement',
          client_benefits: 'High uptime SLA',
          estimated_days: 365,
          estimated_cost: 125000,
        },
        'proj-101'
      ).valid
    ).toBe(true)
  })

  it('displays accessible role="alert" validation errors on invalid UI submission and blocks API call', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ProposalsPage />
      </MemoryRouter>
    )

    const newBtn = await screen.findByRole('button', { name: /new feature proposal/i })
    await user.click(newBtn)

    const dialog = screen.getByRole('dialog', { name: /create smart feature proposal/i })
    expect(dialog).toHaveAttribute('aria-modal', 'true')

    // Try submitting empty required fields
    await user.click(screen.getByRole('button', { name: /submit for client approval/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/feature title must be at least 2 characters/i)
    expect(screen.getByLabelText(/feature title/i)).toHaveAttribute('aria-invalid', 'true')
    expect(proposalsAPI.create).not.toHaveBeenCalled()

    // Enter valid text but negative cost -> rejects with alert
    await user.type(screen.getByLabelText(/feature title/i), 'WhatsApp Order Alerts')
    await user.type(screen.getByLabelText(/feature description/i), 'Automated order status notifications via WhatsApp API')
    await user.type(screen.getByLabelText(/reason for adding/i), 'Client requested real-time alerts')
    await user.type(screen.getByLabelText(/benefits to client/i), 'Fewer customer support tickets')

    const costInput = screen.getByLabelText(/estimated additional cost/i)
    await user.clear(costInput)
    await user.type(costInput, '-500')

    await user.click(screen.getByRole('button', { name: /submit for client approval/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/0 or greater/i)
    expect(proposalsAPI.create).not.toHaveBeenCalled()
  })

  it('submits valid proposal and draft cleanly and supports Escape key dismissal', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ProposalsPage />
      </MemoryRouter>
    )

    await user.click(await screen.findByRole('button', { name: /new feature proposal/i }))

    await user.type(screen.getByLabelText(/feature title/i), '  Razorpay Subscriptions  ')
    await user.type(screen.getByLabelText(/feature description/i), 'Recurring billing webhook and retry pipeline')
    await user.type(screen.getByLabelText(/reason for adding/i), 'Client added SaaS subscription tier')
    await user.type(screen.getByLabelText(/benefits to client/i), 'Recurring revenue automation')

    const daysInput = screen.getByLabelText(/estimated additional time/i)
    await user.clear(daysInput)
    await user.type(daysInput, '4')

    const costInput = screen.getByLabelText(/estimated additional cost/i)
    await user.clear(costInput)
    await user.type(costInput, '12000')

    await user.type(screen.getByLabelText(/deliverable 1 title/i), 'Webhook Handler')

    await user.click(screen.getByRole('button', { name: /save as draft/i }))

    await waitFor(() => {
      expect(proposalsAPI.create).toHaveBeenCalledWith(
        'proj-101',
        expect.objectContaining({
          title: 'Razorpay Subscriptions',
          estimated_days: 4,
          estimated_cost: 12000,
          submit_immediately: false,
          additional_deliverables: [{ title: 'Webhook Handler', description: '' }],
        })
      )
    })

    // Reopen and verify Escape key closes cleanly
    await user.click(screen.getByRole('button', { name: /new feature proposal/i }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
