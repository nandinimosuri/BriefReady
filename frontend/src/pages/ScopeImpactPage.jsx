import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, Edit3, Save } from 'lucide-react'
import { projectsAPI, proposalsAPI } from '../services/api'
import ProjectSelectorBar from '../components/common/ProjectSelectorBar'
import ScopeImpactCard from '../components/scope/ScopeImpactCard'
import StatusBadge from '../components/common/StatusBadge'
import EmptyState from '../components/common/EmptyState'
import { extractErrorMessage } from '../utils/formatters'

export default function ScopeImpactPage() {
  const [projects, setProjects] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [proposals, setProposals] = useState([])
  const [simDays, setSimDays] = useState(3)
  const [simCost, setSimCost] = useState(2000)
  const [editingId, setEditingId] = useState(null)
  const [editDays, setEditDays] = useState(0)
  const [editCost, setEditCost] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadProposals = async (pid) => {
    if (!pid) {
      setProposals([])
      return
    }
    const list = await proposalsAPI.listByProject(pid)
    setProposals(list)
  }

  useEffect(() => {
    setLoading(true)
    projectsAPI
      .list({ include_archived: false })
      .then(async (list) => {
        setProjects(list)
        const pid = list[0]?.id || ''
        setSelectedId(pid)
        if (pid) await loadProposals(pid)
      })
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false))
  }, [])

  const activeProject = projects.find((p) => p.id === selectedId)

  const simulatedImpact = useMemo(() => {
    if (!activeProject) return null
    const baseBudget = Number(activeProject.budget || 0)
    const addCost = Number(simCost || 0)
    const baseDays = Number(activeProject.duration_days || 0)
    const addDays = Number(simDays || 0)
    const pct = baseBudget > 0 ? Math.round((addCost / baseBudget) * 1000) / 10 : 0
    const level = pct >= 30 ? 'High' : pct >= 12 || addDays >= 3 ? 'Medium' : 'Low'
    let updatedDeadline = activeProject.deadline || ''
    if (updatedDeadline) {
      const d = new Date(updatedDeadline)
      if (!Number.isNaN(d.getTime())) {
        d.setDate(d.getDate() + addDays)
        updatedDeadline = d.toISOString().slice(0, 10)
      }
    }
    return {
      is_estimate: true,
      estimate_label: 'SIMULATED ESTIMATE — Official project budget and deadline only update upon client approval.',
      currency: activeProject.currency || '₹',
      current_budget: baseBudget,
      additional_cost: addCost,
      estimated_updated_budget: baseBudget + addCost,
      budget_increase_percent: pct,
      current_duration_days: baseDays,
      additional_days: addDays,
      estimated_updated_duration_days: baseDays + addDays,
      current_deadline: activeProject.deadline,
      estimated_updated_deadline: updatedDeadline,
      additional_deliverables_count: 1,
      additional_deliverables: [{ title: 'Simulated Scope Addition' }],
      overall_impact_level: level,
    }
  }, [activeProject, simCost, simDays])

  const handleSaveEstimates = async (p) => {
    try {
      await proposalsAPI.update(p.project_id, p.id, {
        estimated_days: Number(editDays),
        estimated_cost: Number(editCost),
      })
      setEditingId(null)
      await loadProposals(selectedId)
    } catch (err) {
      setError(extractErrorMessage(err))
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Scope Impact Analyzer</h1>
        <p className="text-sm text-slate-500">
          Simulate and edit estimated development days, cost, and deadline extensions for feature proposals before client sign-off.
        </p>
      </div>

      <ProjectSelectorBar
        projects={projects}
        selectedId={selectedId}
        onChange={async (pid) => {
          setSelectedId(pid)
          await loadProposals(pid)
        }}
        emptyActionTo="/freelancer/requests"
        emptyActionLabel="Review Incoming Requests"
      />

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      {activeProject && (
        <div className="saas-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-electric-600" />
            <h2 className="text-base font-bold text-slate-900">Interactive Estimate Simulator</h2>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Extra Development Days
              </label>
              <input
                type="number"
                min="0"
                value={simDays}
                onChange={(e) => setSimDays(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Additional Estimated Cost ({activeProject.currency})
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={simCost}
                onChange={(e) => setSimCost(e.target.value)}
                className="input-field"
              />
            </div>
          </div>
          {simulatedImpact && <ScopeImpactCard impact={simulatedImpact} />}
        </div>
      )}

      {selectedId && !loading && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Proposal Impact Breakdown</h2>
            <Link to={`/projects/${selectedId}/proposals`} className="btn-secondary text-xs">
              Manage Feature Proposals
            </Link>
          </div>

          {proposals.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No feature proposals for this project yet"
              description="Create a feature proposal to analyze its real cost, deadline, and deliverable impact."
            />
          ) : (
            proposals.map((p) => (
              <div key={p.id} className="saas-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">{p.title}</h3>
                    <StatusBadge status={p.status} />
                  </div>
                  {(p.status === 'draft' || p.status === 'modification_requested') &&
                    (editingId === p.id ? (
                      <div className="flex items-center gap-2 text-xs">
                        <input
                          type="number"
                          min="0"
                          value={editDays}
                          onChange={(e) => setEditDays(e.target.value)}
                          className="input-field py-1 w-20 text-xs"
                          aria-label="Days"
                        />
                        <span>d</span>
                        <input
                          type="number"
                          min="0"
                          value={editCost}
                          onChange={(e) => setEditCost(e.target.value)}
                          className="input-field py-1 w-28 text-xs"
                          aria-label="Cost"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEstimates(p)}
                          className="btn-primary py-1.5 px-3 text-xs"
                        >
                          <Save className="h-3.5 w-3.5" /> Save
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(p.id)
                          setEditDays(p.estimated_days)
                          setEditCost(p.estimated_cost)
                        }}
                        className="btn-secondary py-1.5 text-xs"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit Estimates
                      </button>
                    ))}
                </div>
                <ScopeImpactCard impact={p.impact_analysis} />
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
