import React, { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Edit3,
  MessageSquareWarning,
  Plus,
  Send,
  Trash2,
} from 'lucide-react'
import { projectsAPI, proposalsAPI } from '../services/api'
import { useAutoRefreshOnFocus } from '../hooks/useAutoRefreshOnFocus'
import Modal from '../components/common/Modal'
import StatusBadge from '../components/common/StatusBadge'
import EmptyState from '../components/common/EmptyState'
import ScopeImpactCard from '../components/scope/ScopeImpactCard'
import { extractErrorMessage, formatCurrency, formatDateTime } from '../utils/formatters'

const EMPTY_FORM = {
  title: '',
  description: '',
  reason: '',
  client_benefits: '',
  estimated_days: 3,
  estimated_cost: 2000,
  additional_deliverables: [{ title: '', description: '' }],
  supporting_notes: '',
  ai_suggestion_origin: false,
}

export default function ProposalsPage() {
  const { id: routeProjectId } = useParams()
  const location = useLocation()

  const [projects, setProjects] = useState([])
  const [selectedProjectId, setSelectedProjectId] = useState(routeProjectId || '')
  const [proposals, setProposals] = useState([])
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingProposal, setEditingProposal] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const loadData = async () => {
    setLoading(true)
    setError('')
    try {
      const projList = await projectsAPI.list({ include_archived: false })
      setProjects(projList)
      if (routeProjectId) {
        setSelectedProjectId(routeProjectId)
        const list = await proposalsAPI.listByProject(routeProjectId)
        setProposals(list)
      } else {
        if (!selectedProjectId && projList.length > 0) {
          setSelectedProjectId(projList[0].id)
        }
        const list = await proposalsAPI.listAll()
        setProposals(list)
      }
    } catch (err) {
      setError(extractErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [routeProjectId])

  useAutoRefreshOnFocus(() => {
    loadData()
  }, [routeProjectId])

  useEffect(() => {
    const prefill = location.state?.prefillProposal
    if (prefill) {
      setEditingProposal(null)
      setForm({
        ...EMPTY_FORM,
        ...prefill,
        additional_deliverables: prefill.additional_deliverables?.length
          ? prefill.additional_deliverables
          : [{ title: '', description: '' }],
      })
      setModalOpen(true)
      window.history.replaceState({}, document.title)
    }
  }, [location.state])

  const activeProject = useMemo(
    () => projects.find((p) => p.id === (routeProjectId || selectedProjectId)) || projects[0],
    [projects, routeProjectId, selectedProjectId]
  )

  // Live local preview for Scope Impact Analyzer inside the create/edit modal
  const liveImpactPreview = useMemo(() => {
    if (!activeProject) return null
    const baseBudget = Number(activeProject.budget || 0)
    const addCost = Number(form.estimated_cost || 0)
    const baseDays = Number(activeProject.duration_days || 0)
    const addDays = Number(form.estimated_days || 0)
    const budgetPct = baseBudget > 0 ? Math.round((addCost / baseBudget) * 1000) / 10 : 0
    const timePct = baseDays > 0 ? (addDays / baseDays) * 100 : 0
    const maxPct = Math.max(budgetPct, timePct)
    const level = maxPct >= 30 ? 'High' : maxPct >= 12 || addDays >= 3 ? 'Medium' : 'Low'

    let updatedDeadline = activeProject.deadline || ''
    if (updatedDeadline) {
      const d = new Date(updatedDeadline)
      if (!Number.isNaN(d.getTime())) {
        d.setDate(d.getDate() + addDays)
        updatedDeadline = d.toISOString().slice(0, 10)
      }
    }

    const validDelivs = (form.additional_deliverables || []).filter((x) => x.title?.trim())
    return {
      is_estimate: true,
      estimate_label: 'ESTIMATE — Official budget and deadline will not change until client approval.',
      currency: activeProject.currency || '₹',
      current_budget: baseBudget,
      additional_cost: addCost,
      estimated_updated_budget: baseBudget + addCost,
      budget_increase_percent: budgetPct,
      current_duration_days: baseDays,
      additional_days: addDays,
      estimated_updated_duration_days: baseDays + addDays,
      current_deadline: activeProject.deadline,
      estimated_updated_deadline: updatedDeadline,
      additional_deliverables_count: validDelivs.length,
      additional_deliverables: validDelivs,
      overall_impact_level: level,
    }
  }, [activeProject, form])

  const openCreate = () => {
    setEditingProposal(null)
    setForm(EMPTY_FORM)
    setModalOpen(true)
  }

  const openEdit = (p) => {
    setEditingProposal(p)
    setSelectedProjectId(p.project_id)
    setForm({
      title: p.title,
      description: p.description,
      reason: p.reason,
      client_benefits: p.client_benefits,
      estimated_days: p.estimated_days,
      estimated_cost: p.estimated_cost,
      additional_deliverables: p.additional_deliverables?.length
        ? p.additional_deliverables
        : [{ title: '', description: '' }],
      supporting_notes: p.supporting_notes || '',
      ai_suggestion_origin: Boolean(p.ai_suggestion_origin),
    })
    setModalOpen(true)
  }

  const handleSave = async (submitImmediately) => {
    const pid = routeProjectId || selectedProjectId
    if (!pid) {
      setError('Please select a project first.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const payload = {
        ...form,
        estimated_days: Number(form.estimated_days || 0),
        estimated_cost: Number(form.estimated_cost || 0),
        additional_deliverables: form.additional_deliverables.filter((d) => d.title.trim()),
      }
      if (editingProposal) {
        await proposalsAPI.update(pid, editingProposal.id, payload)
        if (submitImmediately) {
          await proposalsAPI.submit(pid, editingProposal.id)
        }
      } else {
        await proposalsAPI.create(pid, { ...payload, submit_immediately: submitImmediately })
      }
      setModalOpen(false)
      await loadData()
    } catch (err) {
      setError(extractErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const handleSubmitDraft = async (p) => {
    try {
      await proposalsAPI.submit(p.project_id, p.id)
      await loadData()
    } catch (err) {
      setError(extractErrorMessage(err))
    }
  }

  const filteredProposals = proposals.filter(
    (p) => statusFilter === 'all' || p.status === statusFilter
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          {routeProjectId && (
            <Link
              to={`/projects/${routeProjectId}`}
              className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Project
            </Link>
          )}
          <h1 className="text-2xl font-bold text-slate-900">Smart Feature Proposals</h1>
          <p className="text-sm text-slate-500">
            Propose scope additions during development with transparent cost, deadline, and deliverable impact.
          </p>
        </div>

        <button
          type="button"
          disabled={projects.length === 0}
          onClick={openCreate}
          className="btn-primary"
        >
          <Plus className="h-4 w-4" />
          New Feature Proposal
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {['all', 'draft', 'pending_approval', 'approved', 'modification_requested', 'rejected'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              statusFilter === st
                ? 'bg-navy-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {st === 'all' ? 'All' : st.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-electric-600 border-t-transparent" />
        </div>
      ) : filteredProposals.length === 0 ? (
        <EmptyState
          icon={Send}
          title="No feature proposals found"
          description="Create a Smart Feature Proposal when clients request out-of-scope additions or when you convert an AI Suggestion."
          action={
            projects.length > 0 && (
              <button type="button" onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                Create Feature Proposal
              </button>
            )
          }
        />
      ) : (
        <div className="space-y-5">
          {filteredProposals.map((p) => (
            <div key={p.id} className="saas-card p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-slate-900">{p.title}</h2>
                    <StatusBadge status={p.status} />
                    {p.ai_suggestion_origin && (
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700">
                        From AI Suggestion
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Project: <Link to={`/projects/${p.project_id}`} className="font-semibold text-electric-600 hover:underline">{p.project_name}</Link> · Created {formatDateTime(p.created_at)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(p.status === 'draft' || p.status === 'modification_requested') && (
                    <>
                      <button type="button" onClick={() => openEdit(p)} className="btn-secondary text-xs py-2">
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit Estimates & Details
                      </button>
                      <button type="button" onClick={() => handleSubmitDraft(p)} className="btn-primary text-xs py-2">
                        <Send className="h-3.5 w-3.5" />
                        {p.status === 'modification_requested' ? 'Resubmit to Client' : 'Submit for Approval'}
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="grid md:grid-cols-3 gap-4 text-xs">
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <div className="font-bold text-slate-700 mb-1">Feature Description</div>
                  <p className="text-slate-600 leading-relaxed">{p.description}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <div className="font-bold text-slate-700 mb-1">Reason for Addition</div>
                  <p className="text-slate-600 leading-relaxed">{p.reason}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <div className="font-bold text-slate-700 mb-1">Benefits to Client</div>
                  <p className="text-slate-600 leading-relaxed">{p.client_benefits}</p>
                </div>
              </div>

              {p.client_comments && (
                <div className="flex items-start gap-2 rounded-xl border border-cyanbrand-100 bg-cyanbrand-50/60 px-4 py-3 text-xs text-slate-700">
                  <MessageSquareWarning className="h-4 w-4 text-cyanbrand-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Client Decision Comments ({p.decided_by_name}): </span>
                    {p.client_comments}
                  </div>
                </div>
              )}

              <ScopeImpactCard impact={p.impact_analysis} />
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingProposal ? 'Edit Feature Proposal' : 'Create Smart Feature Proposal'}
        subtitle="Adjust estimates and preview real-time Scope Impact before submitting to the client."
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
          {!routeProjectId && !editingProposal && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Project</label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="input-field"
              >
                {projects.map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.name} ({formatCurrency(proj.budget, proj.currency)} · {proj.duration_days}d)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Feature Title</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., AI Chatbot Assistant"
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Feature Description</label>
            <textarea
              rows={2}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input-field"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reason for Adding</label>
              <textarea
                rows={2}
                required
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Benefits to Client</label>
              <textarea
                rows={2}
                required
                value={form.client_benefits}
                onChange={(e) => setForm({ ...form, client_benefits: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Estimated Additional Time (Days)
              </label>
              <input
                type="number"
                min="0"
                value={form.estimated_days}
                onChange={(e) => setForm({ ...form, estimated_days: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Estimated Additional Cost ({activeProject?.currency || '₹'})
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={form.estimated_cost}
                onChange={(e) => setForm({ ...form, estimated_cost: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          {/* Additional Deliverables */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700">Additional Deliverables</label>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    additional_deliverables: [...form.additional_deliverables, { title: '', description: '' }],
                  })
                }
                className="text-xs font-semibold text-electric-600 hover:underline inline-flex items-center gap-1"
              >
                <Plus className="h-3.5 w-3.5" /> Add Deliverable
              </button>
            </div>
            <div className="space-y-2">
              {form.additional_deliverables.map((d, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Deliverable title (e.g. Chatbot UI)"
                    value={d.title}
                    onChange={(e) => {
                      const next = [...form.additional_deliverables]
                      next[idx] = { ...next[idx], title: e.target.value }
                      setForm({ ...form, additional_deliverables: next })
                    }}
                    className="input-field py-2 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Short description"
                    value={d.description}
                    onChange={(e) => {
                      const next = [...form.additional_deliverables]
                      next[idx] = { ...next[idx], description: e.target.value }
                      setForm({ ...form, additional_deliverables: next })
                    }}
                    className="input-field py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        additional_deliverables: form.additional_deliverables.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Supporting Notes</label>
            <input
              type="text"
              value={form.supporting_notes}
              onChange={(e) => setForm({ ...form, supporting_notes: e.target.value })}
              placeholder="Optional implementation or dependency notes..."
              className="input-field"
            />
          </div>

          {/* Live Scope Impact Preview */}
          {liveImpactPreview && <ScopeImpactCard impact={liveImpactPreview} compact />}

          <div className="flex flex-wrap justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(false)}
              className="btn-secondary"
            >
              Save as Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(true)}
              className="btn-primary"
            >
              <Send className="h-4 w-4" />
              {saving ? 'Submitting...' : 'Submit for Client Approval'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
