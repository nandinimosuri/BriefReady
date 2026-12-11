/**
 * Pure domain helpers for Scope Impact calculations and Feature Proposal validation.
 * Used across ProposalsPage, ScopeImpactPage, and automated frontend tests.
 */

export function calculateScopeImpactPreview(project, input = {}) {
  if (!project) return null

  const rawBaseBudget = Number(project.budget)
  const baseBudget = Number.isFinite(rawBaseBudget) && rawBaseBudget >= 0 ? rawBaseBudget : 0

  const rawAddCost = Number(input.estimated_cost ?? 0)
  const addCost = Number.isFinite(rawAddCost) && rawAddCost >= 0 ? rawAddCost : 0

  const rawBaseDays = Number(project.duration_days)
  const baseDays = Number.isFinite(rawBaseDays) && rawBaseDays >= 0 ? Math.trunc(rawBaseDays) : 0

  const rawAddDays = Number(input.estimated_days ?? 0)
  const addDays = Number.isFinite(rawAddDays) && rawAddDays >= 0 ? Math.trunc(rawAddDays) : 0

  const budgetPct =
    baseBudget > 0
      ? Math.round((addCost / baseBudget) * 1000) / 10
      : addCost > 0
      ? 100
      : 0

  const timePct =
    baseDays > 0 ? (addDays / baseDays) * 100 : addDays > 0 ? 100 : 0

  const maxPct = Math.max(budgetPct, timePct)
  const level =
    maxPct >= 30
      ? 'High'
      : maxPct >= 12 || addDays >= 3
      ? 'Medium'
      : 'Low'

  let updatedDeadline = project.deadline || ''
  if (updatedDeadline) {
    const parsed = new Date(updatedDeadline)
    if (!Number.isNaN(parsed.getTime())) {
      parsed.setUTCDate(parsed.getUTCDate() + addDays)
      updatedDeadline = parsed.toISOString().slice(0, 10)
    }
  }

  const deliverablesList = Array.isArray(input.additional_deliverables)
    ? input.additional_deliverables.filter((x) => x && String(x.title || '').trim())
    : []

  return {
    is_estimate: true,
    estimate_label:
      input.estimate_label ||
      'ESTIMATE — Official budget and deadline will not change until client approval.',
    currency: project.currency || '₹',
    current_budget: baseBudget,
    additional_cost: addCost,
    estimated_updated_budget: Math.round((baseBudget + addCost) * 100) / 100,
    budget_increase_percent: budgetPct,
    current_duration_days: baseDays,
    additional_days: addDays,
    estimated_updated_duration_days: baseDays + addDays,
    current_deadline: project.deadline || '',
    estimated_updated_deadline: updatedDeadline,
    additional_deliverables_count:
      input.overrideDeliverablesCount !== undefined
        ? input.overrideDeliverablesCount
        : deliverablesList.length,
    additional_deliverables:
      input.overrideDeliverables !== undefined
        ? input.overrideDeliverables
        : deliverablesList,
    overall_impact_level: level,
  }
}

export function validateProposalForm(form = {}, projectId = '') {
  const fieldErrors = {}
  if (!String(projectId || '').trim()) {
    return { valid: false, message: 'Please select a project first.', fieldErrors }
  }

  const title = String(form.title || '').trim()
  if (title.length < 2) {
    fieldErrors.title = 'Feature title must be at least 2 characters.'
  }

  const description = String(form.description || '').trim()
  if (description.length < 5) {
    fieldErrors.description = 'Feature description must be at least 5 characters.'
  }

  const reason = String(form.reason || '').trim()
  if (reason.length < 3) {
    fieldErrors.reason = 'Reason for adding must be at least 3 characters.'
  }

  const benefits = String(form.client_benefits || '').trim()
  if (benefits.length < 3) {
    fieldErrors.client_benefits = 'Benefits to client must be at least 3 characters.'
  }

  const daysRaw = form.estimated_days
  const daysNum = Number(daysRaw)
  if (daysRaw === '' || daysRaw === null || daysRaw === undefined || !Number.isFinite(daysNum) || daysNum < 0 || daysNum > 365) {
    fieldErrors.estimated_days = 'Estimated additional days must be between 0 and 365.'
  }

  const costRaw = form.estimated_cost
  const costNum = Number(costRaw)
  if (costRaw === '' || costRaw === null || costRaw === undefined || !Number.isFinite(costNum) || costNum < 0) {
    fieldErrors.estimated_cost = 'Estimated additional cost must be 0 or greater.'
  }

  const firstKey = Object.keys(fieldErrors)[0]
  return {
    valid: !firstKey,
    message: firstKey ? fieldErrors[firstKey] : '',
    fieldErrors,
  }
}
