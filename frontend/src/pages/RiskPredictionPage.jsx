import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  History,
  Info,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAuth } from '../context/AuthContext'
import { useRealtimeSync } from '../hooks/useRealtimeSync'
import { projectsAPI, risksAPI } from '../services/api'
import AIBadge from '../components/common/AIBadge'
import EmptyState from '../components/common/EmptyState'
import Modal from '../components/common/Modal'
import ProjectSelectorBar from '../components/common/ProjectSelectorBar'
import StatusBadge from '../components/common/StatusBadge'
import { extractErrorMessage, formatDateTime } from '../utils/formatters'

const getScoreColor = (score) => {
  if (score >= 80) return '#e11d48' // Critical Risk (rose-600)
  if (score >= 60) return '#ea580c' // High Risk (orange-600)
  if (score >= 30) return '#d97706' // Medium Risk (amber-600)
  return '#10b981' // Low Risk (emerald-500)
}

const DEFAULT_WEIGHT_FORM = {
  budget_weight: 20,
  deadline_weight: 18,
  requirement_weight: 16,
  technical_weight: 12,
  scope_creep_weight: 14,
  communication_weight: 10,
  delivery_weight: 10,
}

const WEIGHT_LABELS = [
  { key: 'budget_weight', label: 'Budget Risk Weight' },
  { key: 'deadline_weight', label: 'Deadline Risk Weight' },
  { key: 'requirement_weight', label: 'Requirement Risk Weight' },
  { key: 'technical_weight', label: 'Technical Complexity Weight' },
  { key: 'scope_creep_weight', label: 'Scope Creep Risk Weight' },
  { key: 'communication_weight', label: 'Communication Risk Weight' },
  { key: 'delivery_weight', label: 'Delivery Risk Weight' },
]

export default function RiskPredictionPage() {
  const { id: routeProjectId } = useParams()
  const { user } = useAuth()
  const isFreelancer = String(user?.role || '').trim().toLowerCase() === 'freelancer'

  const [projects, setProjects] = useState([])
  const [selectedId, setSelectedId] = useState(routeProjectId || '')
  const [project, setProject] = useState(null)
  const [assessment, setAssessment] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [analyzing, setAnalyzing] = useState(false)
  const [actionBusyKey, setActionBusyKey] = useState('')
  const [factorFilter, setFactorFilter] = useState('all')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  // Resolve Modal state
  const [resolveTarget, setResolveTarget] = useState(null)
  const [resolveNote, setResolveNote] = useState('')
  const [resolveErr, setResolveErr] = useState('')

  // Weights Config Modal state
  const [configOpen, setConfigOpen] = useState(false)
  const [weightsForm, setWeightsForm] = useState(DEFAULT_WEIGHT_FORM)
  const [savingConfig, setSavingConfig] = useState(false)
  const [configErr, setConfigErr] = useState('')

  useEffect(() => {
    if (routeProjectId) setSelectedId(routeProjectId)
  }, [routeProjectId])

  const loadData = useCallback(async (pid) => {
    const targetId = pid || selectedId
    if (!targetId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const [projData, histData] = await Promise.all([
        projectsAPI.get(targetId),
        risksAPI.list(targetId),
      ])
      setProject(projData)
      setHistory(histData || [])
      setAssessment((histData && histData.length > 0) ? histData[0] : null)
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load risk analysis data.'))
    } finally {
      setLoading(false)
    }
  }, [selectedId])

  useEffect(() => {
    let active = true
    const init = async () => {
      try {
        const list = await projectsAPI.list()
        if (!active) return
        setProjects(list || [])
        if (routeProjectId) {
          await loadData(routeProjectId)
        } else if (list && list.length > 0 && !selectedId) {
          const saved = localStorage.getItem('briefready_active_project_id')
          const chosen = (saved && list.some((p) => p.id === saved)) ? saved : list[0].id
          setSelectedId(chosen)
        } else if (!list || list.length === 0) {
          setLoading(false)
        }
      } catch (err) {
        if (active) {
          setError(extractErrorMessage(err, 'Failed to load projects.'))
          setLoading(false)
        }
      }
    }
    init()
    return () => {
      active = false
    }
  }, [routeProjectId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (selectedId && !routeProjectId) {
      localStorage.setItem('briefready_active_project_id', selectedId)
      loadData(selectedId)
    }
  }, [selectedId, routeProjectId, loadData])

  useRealtimeSync(
    selectedId,
    [
      'risk_updated',
      'estimate_generated',
      'proposal_approved',
      'proposal_submitted',
      'budget_updated',
      'deadline_updated',
      'brief_saved',
      'initial_scope_approved',
      'clarification_answered',
      'deliverable_updated',
    ],
    () => {
      if (selectedId) loadData(selectedId)
    }
  )

  const handleAnalyze = async (useAi = true) => {
    if (!selectedId || analyzing) return
    setAnalyzing(true)
    setError('')
    setMsg('')
    try {
      const res = await risksAPI.analyze(selectedId, { use_ai_explanation: useAi })
      setAssessment(res)
      const hist = await risksAPI.list(selectedId)
      setHistory(hist || [res])
      setMsg(`Risk assessment completed: ${res.overall_score}/100 (${res.risk_category}).`)
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to analyze project risk.'))
    } finally {
      setAnalyzing(false)
    }
  }

  const handleStatusUpdate = async (riskKey, nextStatus, note = '') => {
    if (!selectedId || actionBusyKey) return
    setActionBusyKey(riskKey)
    setError('')
    setMsg('')
    try {
      const res = await risksAPI.updateAction(selectedId, riskKey, {
        status: nextStatus,
        resolution_note: note,
      })
      if (res?.assessment) {
        setAssessment(res.assessment)
        const hist = await risksAPI.list(selectedId)
        setHistory(hist || [res.assessment])
      } else {
        await loadData(selectedId)
      }
      setMsg(`Risk status updated to "${nextStatus.replace('_', ' ')}".`)
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update risk mitigation status.'))
    } finally {
      setActionBusyKey('')
    }
  }

  const openResolveModal = (factor) => {
    setResolveTarget(factor)
    setResolveNote(factor.resolution_note || '')
    setResolveErr('')
  }

  const handleConfirmResolve = async (e) => {
    e.preventDefault()
    if (!resolveNote.trim()) {
      setResolveErr('Please enter a brief explanation of the mitigation/evidence before marking Resolved.')
      return
    }
    const target = resolveTarget
    setResolveTarget(null)
    await handleStatusUpdate(target.risk_key, 'resolved', resolveNote.trim())
  }

  const openWeightsModal = async () => {
    setConfigErr('')
    setConfigOpen(true)
    try {
      const cfg = await risksAPI.getConfig({ project_id: selectedId || undefined })
      if (cfg?.weights) {
        setWeightsForm({ ...DEFAULT_WEIGHT_FORM, ...cfg.weights })
      }
    } catch {
      setWeightsForm(DEFAULT_WEIGHT_FORM)
    }
  }

  const handleSaveWeights = async (e) => {
    e.preventDefault()
    const total = Object.values(weightsForm).reduce((acc, v) => acc + Number(v || 0), 0)
    if (total <= 0) {
      setConfigErr('Total weight across risk categories must be greater than 0.')
      return
    }
    setSavingConfig(true)
    setConfigErr('')
    try {
      const numericWeights = {}
      Object.keys(DEFAULT_WEIGHT_FORM).forEach((k) => {
        numericWeights[k] = Number(weightsForm[k] || 0)
      })
      await risksAPI.updateConfig({ project_id: selectedId || null, weights: numericWeights })
      setConfigOpen(false)
      setMsg('Risk scoring weights saved. Click "Analyze Project Risk" to re-evaluate with updated weights.')
    } catch (err) {
      setConfigErr(extractErrorMessage(err, 'Failed to update risk configuration.'))
    } finally {
      setSavingConfig(false)
    }
  }

  const categoryChartData = useMemo(() => {
    if (!assessment?.category_scores) return []
    return assessment.category_scores.map((c) => ({
      name: c.label.replace(' Risk', ''),
      fullName: c.label,
      score: c.score,
      weight: c.weight,
      contribution: c.weighted_contribution,
    }))
  }, [assessment])

  const historyChartData = useMemo(() => {
    return [...(history || [])]
      .reverse()
      .map((item, idx) => ({
        label: `#${idx + 1}`,
        date: formatDateTime(item.created_at),
        score: item.overall_score,
        category: item.risk_category,
      }))
  }, [history])

  const filteredFactors = useMemo(() => {
    const factors = assessment?.risk_factors || []
    if (factorFilter === 'high_unresolved') {
      return factors.filter((f) => f.action_status !== 'resolved' && ['Critical', 'High'].includes(f.severity))
    }
    if (factorFilter === 'in_progress') {
      return factors.filter((f) => f.action_status === 'in_progress')
    }
    if (factorFilter === 'resolved') {
      return factors.filter((f) => f.action_status === 'resolved')
    }
    return factors
  }, [assessment, factorFilter])

  const unresolvedHighCount = useMemo(
    () =>
      (assessment?.risk_factors || []).filter(
        (f) => f.action_status !== 'resolved' && ['Critical', 'High'].includes(f.severity)
      ).length,
    [assessment]
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          {routeProjectId && (
            <Link
              to={`/projects/${routeProjectId}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Project Overview
            </Link>
          )}
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">AI Project Failure Prediction & Risk Engine</h1>
              <p className="text-sm text-slate-500">
                Inspect deterministic 7-category project risks, root causes, consequences & prevention steps.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isFreelancer && selectedId && (
            <button type="button" onClick={openWeightsModal} className="btn-secondary text-xs">
              <Settings2 className="h-4 w-4" />
              Risk Weights
            </button>
          )}
          {selectedId && (
            <button
              type="button"
              disabled={analyzing}
              onClick={() => handleAnalyze(true)}
              className="btn-primary text-xs"
            >
              <RefreshCw className={`h-4 w-4 ${analyzing ? 'animate-spin' : ''}`} />
              {analyzing ? 'Analyzing Project Signals...' : assessment ? 'Re-Analyze Risk' : 'Run Risk Analysis'}
            </button>
          )}
        </div>
      </div>

      {!routeProjectId && (
        <ProjectSelectorBar
          projects={projects}
          selectedId={selectedId}
          onChange={setSelectedId}
          emptyActionTo={isFreelancer ? '/freelancer/requests' : '/find-freelancers'}
          emptyActionLabel={isFreelancer ? 'Review Incoming Requests' : 'Find Freelancers'}
        />
      )}

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="saas-card p-10 text-center text-sm text-slate-500">
          Loading project risk signals & assessment history...
        </div>
      ) : !selectedId ? (
        <EmptyState
          icon={ShieldAlert}
          title="Select a project to analyze risks"
          description="Choose an active project to inspect budget, deadline, requirement, technical, scope creep, communication, and delivery risk."
        />
      ) : !assessment ? (
        <EmptyState
          icon={ShieldAlert}
          title="No project risk assessment generated yet"
          description={`Run the AI Project Failure Prediction Engine on "${project?.name || 'this project'}" to evaluate 7 risk categories from live project data.`}
          action={
            <button type="button" disabled={analyzing} onClick={() => handleAnalyze(true)} className="btn-primary">
              <ShieldAlert className="h-4 w-4" />
              {analyzing ? 'Analyzing Signals...' : 'Run Project Risk Analysis'}
            </button>
          }
        />
      ) : (
        <>
          {/* A. Overall Project Risk + AI Risk Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="saas-card p-6 flex flex-col justify-between space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Overall Project Risk Score
                  </span>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span
                      className="text-4xl font-extrabold"
                      style={{ color: getScoreColor(assessment.overall_score) }}
                    >
                      {assessment.overall_score}
                    </span>
                    <span className="text-sm font-semibold text-slate-400">/ 100</span>
                  </div>
                </div>
                <StatusBadge status={assessment.risk_category} />
              </div>

              <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(100, Math.max(2, assessment.overall_score))}%`,
                    backgroundColor: getScoreColor(assessment.overall_score),
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={assessment.trend || 'initial'} />
                  {assessment.score_delta !== null && assessment.score_delta !== undefined && (
                    <span
                      className={`inline-flex items-center gap-0.5 font-semibold ${
                        assessment.score_delta < 0
                          ? 'text-emerald-600'
                          : assessment.score_delta > 0
                          ? 'text-rose-600'
                          : 'text-slate-500'
                      }`}
                    >
                      {assessment.score_delta < 0 ? (
                        <TrendingDown className="h-3.5 w-3.5" />
                      ) : assessment.score_delta > 0 ? (
                        <TrendingUp className="h-3.5 w-3.5" />
                      ) : null}
                      {assessment.score_delta > 0 ? `+${assessment.score_delta}` : assessment.score_delta} vs prev
                    </span>
                  )}
                </div>
                <span className="text-slate-500 font-medium">
                  {unresolvedHighCount} unresolved high/critical
                </span>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-[11px] text-slate-600 flex items-start gap-2">
                <Info className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <span>{assessment.disclaimer}</span>
              </div>
            </div>

            {/* AI Risk Summary & Data Completeness */}
            <div className="saas-card p-6 lg:col-span-2 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">AI Risk Summary & Signal Coverage</h2>
                  <AIBadge mode={assessment.ai_mode} />
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">{assessment.ai_summary}</p>
                <p className="text-xs text-slate-500">
                  {assessment.ai_notice} · Evaluated {formatDateTime(assessment.created_at)}
                </p>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Database Signal Coverage (Unavailable Fields Marked Unknown)
                </div>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(assessment.data_completeness || {}).map(([signalKey, state]) => {
                    const isUnknown = state === 'Unknown'
                    return (
                      <span
                        key={signalKey}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                          isUnknown
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        <span className="capitalize">{signalKey.replace(/_/g, ' ')}:</span>
                        <span>{state}</span>
                      </span>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* B. Risk Category Breakdown (Chart + 7 Cards) */}
          <div className="saas-card p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">7-Category Risk Breakdown</h2>
                <p className="text-xs text-slate-500">
                  Deterministic category risk scores (0–100) weighted into the composite score.
                </p>
              </div>
              <div className="text-xs text-slate-500">
                0–29 Low · 30–59 Medium · 60–79 High · 80–100 Critical
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip
                    formatter={(val, name) =>
                      name === 'score' ? [`${val} / 100`, 'Category Score'] : [val, name]
                    }
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                  />
                  <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                    {categoryChartData.map((entry) => (
                      <Cell key={entry.fullName} fill={getScoreColor(entry.score)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
              {(assessment.category_scores || []).map((cat) => (
                <div key={cat.key} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-bold text-slate-900">{cat.label}</div>
                    <span
                      className="text-sm font-extrabold"
                      style={{ color: getScoreColor(cat.score) }}
                    >
                      {cat.score}/100
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, Math.max(2, cat.score))}%`,
                        backgroundColor: getScoreColor(cat.score),
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Weight: {cat.weight}%</span>
                    <span>Weighted: +{cat.weighted_contribution}</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-snug">{cat.summary}</p>
                  {cat.data_status === 'Unknown' && (
                    <span className="inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                      Data: Unknown
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* C. Major Risk Factors + Action Tracking */}
          <div className="saas-card p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Major Risk Factors & Action Tracking ({assessment.risk_factors?.length || 0})
                </h2>
                <p className="text-xs text-slate-500">
                  Grounded explanations showing actual data, root causes, consequences & mitigation controls.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: `All (${assessment.risk_factors?.length || 0})` },
                  { id: 'high_unresolved', label: `Unresolved High/Critical (${unresolvedHighCount})` },
                  {
                    id: 'in_progress',
                    label: `In Progress (${(assessment.risk_factors || []).filter((f) => f.action_status === 'in_progress').length})`,
                  },
                  {
                    id: 'resolved',
                    label: `Resolved (${(assessment.risk_factors || []).filter((f) => f.action_status === 'resolved').length})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFactorFilter(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      factorFilter === tab.id
                        ? 'bg-navy-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredFactors.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                No risk factors match the selected filter.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredFactors.map((rf) => {
                  const busy = actionBusyKey === rf.risk_key
                  return (
                    <div
                      key={rf.risk_key}
                      className={`rounded-2xl border p-5 space-y-3 transition ${
                        rf.action_status === 'resolved'
                          ? 'border-emerald-200 bg-emerald-50/30'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold text-slate-900">{rf.title}</h3>
                            <StatusBadge status={rf.severity} />
                            <StatusBadge status={rf.action_status} />
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                              {rf.category}
                            </span>
                          </div>
                          <div className="text-xs font-medium text-slate-700">
                            <span className="text-slate-500">Observed Data:</span> {rf.actual_data}
                          </div>
                        </div>

                        {isFreelancer && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {rf.action_status !== 'in_progress' && rf.action_status !== 'resolved' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleStatusUpdate(rf.risk_key, 'in_progress', rf.resolution_note || '')}
                                className="btn-secondary text-xs"
                              >
                                <Clock className="h-3.5 w-3.5 text-amber-600" />
                                Mark In Progress
                              </button>
                            )}
                            {rf.action_status !== 'resolved' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openResolveModal(rf)}
                                className="btn-primary text-xs"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Mark Resolved
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleStatusUpdate(rf.risk_key, 'open', '')}
                                className="btn-secondary text-xs"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Reopen Risk
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                        <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                          <div className="font-bold text-slate-800 mb-1">Why This Risk Exists</div>
                          <p className="text-slate-600 leading-relaxed">{rf.reason}</p>
                        </div>
                        <div className="rounded-xl bg-rose-50/50 border border-rose-200/60 p-3">
                          <div className="font-bold text-rose-900 mb-1">Possible Consequence</div>
                          <p className="text-rose-800/90 leading-relaxed">{rf.consequence}</p>
                        </div>
                        <div className="rounded-xl bg-emerald-50/50 border border-emerald-200/70 p-3">
                          <div className="font-bold text-emerald-900 mb-1">Recommended Prevention</div>
                          <p className="text-emerald-900/90 leading-relaxed">{rf.prevention}</p>
                        </div>
                      </div>

                      {rf.resolution_note && (
                        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs text-emerald-900">
                          <strong>Mitigation Note</strong>
                          {rf.updated_by_name ? ` (${rf.updated_by_name})` : ''}: {rf.resolution_note}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Prevention Recommendations + Risk History & Monitoring */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Prioritized Prevention Checklist */}
            <div className="saas-card p-6 space-y-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-500" />
                <h2 className="text-base font-bold text-slate-900">Prioritized Prevention Checklist</h2>
              </div>
              {!(assessment.recommendations && assessment.recommendations.length > 0) ? (
                <p className="text-sm text-slate-500">No urgent preventive actions triggered right now.</p>
              ) : (
                <div className="space-y-2.5">
                  {assessment.recommendations.map((rec, i) => (
                    <div
                      key={`${rec.risk_key}-${i}`}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={rec.severity} />
                          <span className="text-xs font-bold text-slate-800">{rec.title}</span>
                        </div>
                        <StatusBadge status={rec.action_status} />
                      </div>
                      <p className="text-xs text-slate-600">{rec.action_text}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Risk History & Monitoring */}
            <div className="saas-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History className="h-5 w-5 text-electric-600" />
                  <h2 className="text-base font-bold text-slate-900">Risk History & Monitoring</h2>
                </div>
                <span className="text-xs text-slate-500">{history.length} assessment(s)</span>
              </div>

              {historyChartData.length > 1 && (
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={historyChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip
                        formatter={(val) => [`${val}/100`, 'Overall Risk']}
                        labelFormatter={(_, payload) => payload?.[0]?.payload?.date || ''}
                      />
                      <Line
                        type="monotone"
                        dataKey="score"
                        stroke="#2563eb"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#2563eb' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {history.map((snap) => (
                  <div
                    key={snap.id}
                    className="rounded-xl border border-slate-200 p-3.5 space-y-1.5 text-xs bg-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-900">{snap.overall_score}/100</span>
                        <StatusBadge status={snap.risk_category} />
                        <StatusBadge status={snap.trend || 'initial'} />
                      </div>
                      <span className="text-[11px] text-slate-500">{formatDateTime(snap.created_at)}</span>
                    </div>
                    {snap.newly_identified_risks?.length > 0 && (
                      <div className="text-rose-700">
                        <strong>New risks:</strong> {snap.newly_identified_risks.join(', ')}
                      </div>
                    )}
                    {snap.resolved_risks?.length > 0 && (
                      <div className="text-emerald-700">
                        <strong>Resolved:</strong> {snap.resolved_risks.join(', ')}
                      </div>
                    )}
                    {snap.severity_changes?.length > 0 && (
                      <div className="text-amber-700">
                        <strong>Severity shifts:</strong>{' '}
                        {snap.severity_changes
                          .map((c) => `${c.title} (${c.previous_severity} -> ${c.current_severity})`)
                          .join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Resolve Risk Modal (requires explicit evidence / mitigation note) */}
      <Modal
        open={Boolean(resolveTarget)}
        onClose={() => setResolveTarget(null)}
        title="Confirm Risk Mitigation & Resolution"
      >
        <form onSubmit={handleConfirmResolve} className="space-y-4">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
            <strong>{resolveTarget?.title}</strong>
            <p className="mt-1 text-slate-500">{resolveTarget?.prevention}</p>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Mitigation Applied / Evidence Note *
            </label>
            <textarea
              rows={3}
              value={resolveNote}
              onChange={(e) => {
                setResolveNote(e.target.value)
                setResolveErr('')
              }}
              placeholder="Describe the concrete action or client confirmation that resolved this risk..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-electric-500 focus:outline-none"
            />
            {resolveErr && <p className="mt-1 text-xs text-rose-600">{resolveErr}</p>}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setResolveTarget(null)} className="btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" className="btn-primary text-xs">
              <CheckCircle2 className="h-4 w-4" />
              Confirm Resolved
            </button>
          </div>
        </form>
      </Modal>

      {/* Risk Weights Modal (Freelancer only) */}
      <Modal
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        title="Configure Risk Category Weights"
      >
        <form onSubmit={handleSaveWeights} className="space-y-4">
          <p className="text-xs text-slate-500">
            Adjust relative importance for each of the 7 risk categories (weights are normalized automatically).
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {WEIGHT_LABELS.map(({ key, label }) => (
              <div key={key}>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{label}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="1"
                  value={weightsForm[key]}
                  onChange={(e) => setWeightsForm((prev) => ({ ...prev, [key]: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-electric-500 focus:outline-none"
                />
              </div>
            ))}
          </div>
          {configErr && <p className="text-xs text-rose-600">{configErr}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setWeightsForm(DEFAULT_WEIGHT_FORM)} className="btn-secondary text-xs">
              Reset Defaults
            </button>
            <button type="button" onClick={() => setConfigOpen(false)} className="btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" disabled={savingConfig} className="btn-primary text-xs">
              <Activity className="h-4 w-4" />
              {savingConfig ? 'Saving...' : 'Save Weights'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
