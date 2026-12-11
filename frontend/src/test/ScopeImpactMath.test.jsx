import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { calculateScopeImpactPreview } from '../utils/scopeImpact'
import ScopeImpactCard from '../components/scope/ScopeImpactCard'
import ScopeImpactPage from '../pages/ScopeImpactPage'

vi.mock('../services/api', () => ({
  projectsAPI: {
    list: vi.fn().mockResolvedValue([
      {
        id: 'proj-1',
        name: 'E-Commerce Website',
        currency: '₹',
        budget: 50000,
        duration_days: 30,
        deadline: '2026-12-30',
      },
    ]),
  },
  proposalsAPI: {
    listByProject: vi.fn().mockResolvedValue([]),
    update: vi.fn().mockResolvedValue({}),
  },
}))

describe('Scope Impact Math & Edge Cases', () => {
  const baseProject = {
    budget: 50000,
    duration_days: 30,
    deadline: '2026-12-30',
    currency: '₹',
  }

  it('computes accurate Low, Medium, and High impact levels & date rollovers', () => {
    // Low impact: +2,500 (5% budget), +1 day (3.3% time) -> Low
    const low = calculateScopeImpactPreview(baseProject, {
      estimated_cost: 2500,
      estimated_days: 1,
      additional_deliverables: [{ title: 'FAQ Tooltip' }],
    })
    expect(low.estimated_updated_budget).toBe(52500)
    expect(low.budget_increase_percent).toBe(5)
    expect(low.estimated_updated_duration_days).toBe(31)
    expect(low.estimated_updated_deadline).toBe('2026-12-31')
    expect(low.overall_impact_level).toBe('Low')
    expect(low.additional_deliverables_count).toBe(1)

    // Medium impact: +7,500 (15% budget >= 12%), +3 days -> crosses year boundary to 2027-01-02
    const med = calculateScopeImpactPreview(baseProject, {
      estimated_cost: 7500,
      estimated_days: 3,
      additional_deliverables: [{ title: 'Wishlist' }, { title: '' }],
    })
    expect(med.budget_increase_percent).toBe(15)
    expect(med.estimated_updated_deadline).toBe('2027-01-02')
    expect(med.overall_impact_level).toBe('Medium')
    expect(med.additional_deliverables_count).toBe(1) // filters blank deliverables

    // High impact: +15,000 (30% budget)
    const highBudget = calculateScopeImpactPreview(baseProject, {
      estimated_cost: 15000,
      estimated_days: 2,
    })
    expect(highBudget.budget_increase_percent).toBe(30)
    expect(highBudget.overall_impact_level).toBe('High')

    // High impact triggered by >= 30% timeline growth even when cost is modest
    const highTime = calculateScopeImpactPreview(baseProject, {
      estimated_cost: 1000,
      estimated_days: 10,
    })
    expect(highTime.overall_impact_level).toBe('High')
  })

  it('handles zero base budget, negative/NaN invalid inputs, and malformed deadlines safely', () => {
    expect(calculateScopeImpactPreview(null, { estimated_cost: 1000 })).toBeNull()

    const zeroBase = calculateScopeImpactPreview(
      { budget: 0, duration_days: 0, deadline: '' },
      { estimated_cost: 5000, estimated_days: 2 }
    )
    expect(zeroBase.budget_increase_percent).toBe(100)
    expect(zeroBase.estimated_updated_budget).toBe(5000)

    const zeroAll = calculateScopeImpactPreview(
      { budget: 0, duration_days: 0, deadline: '' },
      { estimated_cost: 0, estimated_days: 0 }
    )
    expect(zeroAll.budget_increase_percent).toBe(0)
    expect(zeroAll.overall_impact_level).toBe('Low')

    const invalidInputs = calculateScopeImpactPreview(
      { budget: -100, duration_days: 'bad', deadline: 'not-a-date', currency: '$' },
      { estimated_cost: -500, estimated_days: 'NaN' }
    )
    expect(invalidInputs.current_budget).toBe(0)
    expect(invalidInputs.additional_cost).toBe(0)
    expect(invalidInputs.additional_days).toBe(0)
    expect(invalidInputs.estimated_updated_deadline).toBe('not-a-date')
  })

  it('renders ScopeImpactCard and recalculates live inside ScopeImpactPage', async () => {
    const sample = calculateScopeImpactPreview(baseProject, {
      estimated_cost: 10000,
      estimated_days: 5,
      additional_deliverables: [{ title: 'Razorpay Checkout' }],
    })
    const { rerender } = render(<ScopeImpactCard impact={sample} />)
    expect(screen.getByText('Medium')).toBeInTheDocument()
    expect(screen.getByText('ESTIMATE ONLY')).toBeInTheDocument()
    expect(screen.getByText(/Razorpay Checkout/i)).toBeInTheDocument()

    rerender(<ScopeImpactCard impact={{ ...sample, is_estimate: false }} />)
    expect(screen.getByText('APPLIED TO SCOPE')).toBeInTheDocument()

    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ScopeImpactPage />
      </MemoryRouter>
    )

    const daysInput = await screen.findByLabelText(/extra development days/i)
    const costInput = screen.getByLabelText(/additional estimated cost/i)

    await user.clear(daysInput)
    await user.type(daysInput, '10')
    await user.clear(costInput)
    await user.type(costInput, '20000')

    expect(screen.getByText('High')).toBeInTheDocument()
    expect(screen.getByText(/\+10 day\(s\)/i)).toBeInTheDocument()
  })
})
