import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  Cpu,
  Download,
  HelpCircle,
  Layers,
  Lightbulb,
  RefreshCw,
  Settings2,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAuth } from '../context/AuthContext'
import { estimationsAPI, projectsAPI } from '../services/api'
import AIBadge from '../components/common/AIBadge'
import EmptyState from '../components/common/EmptyState'
import Modal from '../components/common/Modal'
import ProjectSelectorBar from '../components/common/ProjectSelectorBar'
import StatusBadge from '../components/common/StatusBadge'
import { extractErrorMessage, formatCurrency, formatDate, formatDateTime } from '../utils/formatters'
import { exportEstimationReportPDF } from '../utils/pdfExport'

const COMPLEXITY_COLORS = {
  Low: '#10b981',
  Medium: '#f59e0b',
  High: '#ef4444',
}

export default function BudgetEstimatorPage() {
  const { id: routeProjectId } = useParams()
  const { user } = useAuth()
  const isFreelancer = String(user?.role || '').trim().toLowerCase() === 'freelancer'

  const [projects, setProjects] = useState([])
  const [selectedId, setSelectedId] = useState(routeProjectId || '')
  const [project, setProject] = useState(null)

  const [estimatesHistory, setEstimatesHistory] = useState([])
  const [activeEstimate, setActiveEstimate] = useState(null)
  const [config, setConfig] = useState(null)

  const [confirmedOptional, setConfirmedOptional] = useState([])
  const [includeContingency, setIncludeContingency] = useState(true)
  const [customReqText, setCustomReqText] = useState('')
  const [showCustomInput, setShowCustomInput] = useState(false)

  const [configModalOpen, setConfigModalOpen] = useState(false)
  const [configDraft, setConfigDraft] = useState(null)
  const [configError, setConfigError] = useState('')

  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [savingConfig, setSavingConfig] = useState(false)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const loadProjectEstimationData = useCallback(async (pid) => {
    if (!pid) {
      setProject(null)
      setEstimatesHistory([])
      setActiveEstimate(null)
      setConfig(null)
      return
    }
    const [proj, history, cfg] = await Promise.all([
      projectsAPI.get(pid),
      estimationsAPI.list(pid).catch(() => []),
      estimationsAPI.getConfig({ project_id: pid }).catch(() => null),
    ])
    setProject(proj)
    setEstimatesHistory(history)
    setConfig(cfg)
    if (history.length > 0) {
      setActiveEstimate(history[0])
      setConfirmedOptional(history[0].confirmed_optional_modules || [])
    } else {
      setActiveEstimate(null)
      setConfirmedOptional([])
    }
  }, [])

  useEffect(() => {
    setLoading(true)
    setError('')
    projectsAPI
      .list({ include_archived: false })
      .then(async (list) => {
        setProjects(list)
        const activeId = routeProjectId || selectedId || list[0]?.id || ''
        setSelectedId(activeId)
        if (activeId) await loadProjectEstimationData(activeId)
      })
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false))
  }, [routeProjectId, loadProjectEstimationData])

  const handleProjectChange = async (pid) => {
    setSelectedId(pid)
    setLoading(true)
    setMsg('')
    setError('')
    setCustomReqText('')
    try {
      await loadProjectEstimationData(pid)
    } catch (err) {
      setError(extractErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const handleGenerateEstimate = async (optionalOverride = null) => {
    if (!selectedId) return
    setGenerating(true)
    setError('')
    setMsg('')
    try {
      const optList = optionalOverride !== null ? optionalOverride : confirmedOptional
      const created = await estimationsAPI.generate(selectedId, {
        custom_requirements_text: customReqText.trim() ? customReqText.trim() : null,
        confirmed_optional_modules: optList,
        include_contingency: includeContingency,
      })
      setActiveEstimate(created)
      setEstimatesHistory((prev) => [created, ...prev])
      setMsg('Feasibility & budget estimate generated and saved to project history.')
    } catch (err) {
      setError(extractErrorMessage(err))
    } finally {
      setGenerating(false)
    }
  }

  const openConfigModal = () => {
    if (!config) return
    setConfigError('')
    setConfigDraft({
      project_id: selectedId || null,
      currency: project?.currency || config.currency || '₹',
      hours_per_working_day: config.hours_per_working_day ?? 6,
      parallel_team_factor: config.parallel_team_factor ?? 1.25,
      contingency_percent: config.contingency_percent ?? 10,
      hourly_rates: { ...(config.hourly_rates || {}) },
    })
    setConfigModalOpen(true)
  }

  const handleSaveConfig = async (e) => {
    e.preventDefault()
    if (!configDraft) return
    setSavingConfig(true)
    setConfigError('')
    try {
      const updated = await estimationsAPI.updateConfig({
        ...configDraft,
        hours_per_working_day: Number(configDraft.hours_per_working_day),
        parallel_team_factor: Number(configDraft.parallel_team_factor),
        contingency_percent: Number(configDraft.contingency_percent),
        hourly_rates: Object.fromEntries(
          Object.entries(configDraft.hourly_rates).map(([k, v]) => [k, Number(v)])
        ),
      })
      setConfig(updated)
      setConfigModalOpen(false)
      setMsg('Hourly rates & estimation parameters updated. Recalculating estimate...')
      await handleGenerateEstimate()
    } catch (err) {
      setConfigError(extractErrorMessage(err))
    } finally {
      setSavingConfig(false)
    }
  }

  const toggleOptionalModule = (modKey) => {
    setConfirmedOptional((prev) =>
      prev.includes(modKey) ? prev.filter((k) => k !== modKey) : [...prev, modKey]
    )
  }

  // Chart datasets
  const moduleChartData = useMemo(() => {
    if (!activeEstimate?.modules) return []
    return activeEstimate.modules.map((m) => ({
      name: m.module_name.length > 18 ? `${m.module_name.slice(0, 16)}…` : m.module_name,
      fullName: m.module_name,
      cost: m.estimated_cost,
      hours: m.estimated_hours,
    }))
  }, [activeEstimate])

  const complexityChartData = useMemo(() => {
    const ca = activeEstimate?.complexity_analysis
    if (!ca) return []
    return [
      { name: 'Low', value: ca.low_modules_count || 0 },
      { name: 'Medium', value: ca.medium_modules_count || 0 },
      { name: 'High', value: ca.high_modules_count || 0 },
    ].filter((x) => x.value > 0)
  }, [activeEstimate])

  const budgetComparisonChartData = useMemo(() => {
    const bv = activeEstimate?.budget_variance
    if (!bv) return []
    return [
      { name: 'Client Budget', amount: bv.client_budget },
      { name: 'Est. Minimum', amount: bv.estimated_min_cost },
      { name: 'Est. Midpoint', amount: bv.estimated_midpoint_cost },
      { name: 'Est. Maximum', amount: bv.estimated_max_cost },
    ]
  }, [activeEstimate])

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-electric-600 border-t-transparent" />
      </div>
    )
  }

  const est = activeEstimate
  const cur = est?.currency || project?.currency || '₹'

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          {routeProjectId && (
            <Link
              to={`/projects/${routeProjectId}`}
              className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to {project?.name || 'Project'}
            </Link>
          )}
          <h1 className="text-2xl font-bold text-slate-900">
            AI Complexity, Effort &amp; Budget Feasibility Estimator
          </h1>
          <p className="text-sm text-slate-500">
            Transparent module-wise engineering effort, configurable hourly rates, &ldquo;Why This Budget?&rdquo; breakdown, and client budget/timeline feasibility analysis.
          </p>
        </div>

        {selectedId && (
          <div className="flex flex-wrap items-center gap-2">
            {isFreelancer && config && (
              <button type="button" onClick={openConfigModal} className="btn-secondary text-xs">
                <Settings2 className="h-4 w-4 text-slate-600" />
                Configure Rates
              </button>
            )}
            {est && (
              <button
                type="button"
                onClick={() => exportEstimationReportPDF({ project, estimate: est })}
                className="btn-secondary text-xs"
              >
                <Download className="h-4 w-4" />
                Export PDF Report
              </button>
            )}
            <button
              type="button"
              disabled={generating}
              onClick={() => handleGenerateEstimate()}
              className="btn-primary text-xs"
            >
              {generating ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Calculating...
                </>
              ) : (
                <>
                  <Calculator className="h-4 w-4" />
                  {est ? 'Recalculate Estimate' : 'Generate Feasibility Estimate'}
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {!routeProjectId && (
        <ProjectSelectorBar
          projects={projects}
          selectedId={selectedId}
          onChange={handleProjectChange}
          emptyActionTo={isFreelancer ? '/freelancer/requests' : '/find-freelancers'}
          emptyActionLabel={isFreelancer ? 'Review Incoming Requests' : 'Find Freelancers'}
        />
      )}

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      {/* Optional Controls Bar: Revision / Optional Re-analysis + History */}
      {selectedId && (
        <div className="saas-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeContingency}
                  onChange={(e) => setIncludeContingency(e.target.checked)}
                  className="rounded border-slate-300 text-electric-600"
                />
                Include Risk &amp; Contingency Allowance ({config?.contingency_percent ?? 10}%+)
              </label>
              <button
                type="button"
                onClick={() => setShowCustomInput((v) => !v)}
                className="font-semibold text-electric-600 hover:underline"
              >
                {showCustomInput ? 'Hide Revised Requirements Override' : '+ Test Revised Requirements Text'}
              </button>
            </div>

            {estimatesHistory.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-500">Saved Runs:</span>
                <select
                  value={est?.id || ''}
                  onChange={(e) => {
                    const found = estimatesHistory.find((x) => x.id === e.target.value)
                    if (found) {
                      setActiveEstimate(found)
                      setConfirmedOptional(found.confirmed_optional_modules || [])
                    }
                  }}
                  className="input-field py-1.5 text-xs w-56"
                >
                  {estimatesHistory.map((item, idx) => (
                    <option key={item.id} value={item.id}>
                      #{estimatesHistory.length - idx} · {formatDateTime(item.created_at)} ({item.overall_complexity})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {showCustomInput && (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Optional Revised Requirements Text (leave blank to analyze saved Project Brief &amp; Client Request)
              </label>
              <textarea
                rows={3}
                value={customReqText}
                onChange={(e) => setCustomReqText(e.target.value)}
                placeholder="Paste revised scope requirements here to run a fresh feasibility comparison..."
                className="input-field text-xs"
              />
            </div>
          )}
        </div>
      )}

      {selectedId && !est ? (
        <EmptyState
          icon={Calculator}
          title="No feasibility estimate generated yet"
          description="Click Generate Feasibility Estimate to decompose requirements into module-wise engineering hours, configurable cost ranges, budget variance, and timeline feasibility."
          action={
            <button
              type="button"
              disabled={generating}
              onClick={() => handleGenerateEstimate()}
              className="btn-primary"
            >
              <Sparkles className="h-4 w-4" />
              {generating ? 'Analyzing Scope...' : 'Generate Feasibility Estimate'}
            </button>
          }
        />
      ) : est ? (
        <>
          {/* 1. Estimation Overview & Disclaimer */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
            <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">ESTIMATE ONLY (Not a Guaranteed Quotation): </span>
              {est.disclaimer}
            </div>
          </div>

          <AIBadge aiMode={est.ai_mode} aiModel={est.ai_model} notice={est.ai_notice} />

          {/* 2-5. Overview KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            <div className="saas-card p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Project Complexity</span>
                <Cpu className="h-4 w-4 text-electric-600" />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <StatusBadge status={est.overall_complexity} />
                <span className="text-xs text-slate-500">{est.modules.length} modules</span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 truncate" title={est.project_type}>
                {est.project_type}
              </p>
            </div>

            <div className="saas-card p-4 xl:col-span-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Total Estimated Budget Range</span>
                <Coins className="h-4 w-4 text-electric-600" />
              </div>
              <div className="mt-2 text-xl font-extrabold text-slate-900">
                {formatCurrency(est.estimated_cost_min, cur)} – {formatCurrency(est.estimated_cost_max, cur)}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Midpoint: <strong className="text-slate-800">{formatCurrency(est.estimated_cost_midpoint, cur)}</strong> ·
                Modules: {formatCurrency(est.module_cost_subtotal, cur)} + Contingency:{' '}
                {formatCurrency(est.contingency_amount, cur)} ({est.contingency_percent}%)
              </p>
            </div>

            <div className="saas-card p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Total Engineering Hours</span>
                <Clock className="h-4 w-4 text-cyanbrand-600" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-slate-900">{est.total_engineering_hours} hrs</div>
              <p className="mt-1 text-[11px] text-slate-500">
                Base effort: {est.base_hours_subtotal} hrs (before complexity weights)
              </p>
            </div>

            <div className="saas-card p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Estimated Duration</span>
                <Calendar className="h-4 w-4 text-navy-700" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-slate-900">
                {est.timeline_feasibility?.estimated_calendar_days} days
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {est.timeline_feasibility?.estimated_working_days} working days ({est.timeline_feasibility?.hours_per_day}h/day ×{' '}
                {est.timeline_feasibility?.parallel_team_factor}x)
              </p>
            </div>
          </div>

          {/* 11 & 12. Client Budget Variance + Timeline Feasibility */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="saas-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">Client Budget Variance Analysis</h2>
                <StatusBadge status={est.budget_variance?.status} />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-400">Client Budget</div>
                  <div className="mt-1 font-bold text-slate-900">
                    {formatCurrency(est.budget_variance?.client_budget, cur)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-400">Est. Min – Max</div>
                  <div className="mt-1 font-bold text-slate-900">
                    {formatCurrency(est.budget_variance?.estimated_min_cost, cur)} –{' '}
                    {formatCurrency(est.budget_variance?.estimated_max_cost, cur)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-400">Difference (vs Mid)</div>
                  <div
                    className={`mt-1 font-bold ${
                      (est.budget_variance?.budget_difference || 0) < 0 ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {(est.budget_variance?.budget_difference || 0) >= 0 ? '+' : ''}
                    {formatCurrency(est.budget_variance?.budget_difference, cur)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-400">Variance %</div>
                  <div
                    className={`mt-1 font-bold ${
                      (est.budget_variance?.variance_percent || 0) < 0 ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {(est.budget_variance?.variance_percent || 0) >= 0 ? '+' : ''}
                    {est.budget_variance?.variance_percent}%
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                {est.budget_variance?.explanation}
              </p>
            </div>

            <div className="saas-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">Timeline Feasibility Analysis</h2>
                <StatusBadge status={est.timeline_feasibility?.status} />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-400">Requested Deadline</div>
                  <div className="mt-1 font-bold text-slate-900">
                    {formatDate(est.timeline_feasibility?.requested_deadline)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {est.timeline_feasibility?.requested_duration_days} days allotted
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-400">Est. Delivery Duration</div>
                  <div className="mt-1 font-bold text-slate-900">
                    {est.timeline_feasibility?.estimated_calendar_days} calendar days
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {est.timeline_feasibility?.estimated_working_days} working days
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 col-span-2 sm:col-span-1">
                  <div className="text-slate-400">Projected Completion</div>
                  <div className="mt-1 font-bold text-slate-900">
                    {formatDate(est.timeline_feasibility?.estimated_completion_date)}
                  </div>
                </div>
              </div>

              {est.timeline_feasibility?.scheduling_risks?.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-rose-700">Scheduling Risks:</div>
                  <ul className="space-y-1 text-xs text-slate-600">
                    {est.timeline_feasibility.scheduling_risks.map((r, i) => (
                      <li key={i} className="rounded-lg bg-rose-50/70 border border-rose-100 px-3 py-1.5">
                        • {r}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {est.timeline_feasibility?.recommendations?.length > 0 && (
                <div className="space-y-1">
                  <div className="text-xs font-bold text-slate-700">Schedule Guidance:</div>
                  <ul className="space-y-1 text-xs text-slate-600">
                    {est.timeline_feasibility.recommendations.map((rec, i) => (
                      <li key={i}>• {rec}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* 8. Complexity Analysis Breakdown */}
          <div className="saas-card p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Technical Complexity Analysis</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              {[
                { label: 'Frontend Complexity', val: est.complexity_analysis?.frontend_complexity },
                { label: 'Backend Complexity', val: est.complexity_analysis?.backend_complexity },
                { label: 'Database Complexity', val: est.complexity_analysis?.database_complexity },
                { label: 'Integration Complexity', val: est.complexity_analysis?.integration_complexity },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex items-center justify-between">
                  <span className="font-semibold text-slate-700">{item.label}</span>
                  <StatusBadge status={item.val || 'Low'} />
                </div>
              ))}
            </div>
          </div>

          {/* Visual Charts Grid (4 Charts) */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="saas-card p-5">
              <h3 className="text-base font-bold text-slate-900">Cost Distribution by Module ({cur})</h3>
              <p className="text-xs text-slate-500 mb-4">Module Hours × Applicable Hourly Rate</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={moduleChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} interval={0} angle={-15} textAnchor="end" height={50} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip formatter={(v) => formatCurrency(v, cur)} />
                    <Bar dataKey="cost" name="Module Cost" fill="#2563eb" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="saas-card p-5">
              <h3 className="text-base font-bold text-slate-900">Engineering Hours by Module</h3>
              <p className="text-xs text-slate-500 mb-4">Complexity-adjusted effort breakdown (hours)</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={moduleChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} interval={0} angle={-15} textAnchor="end" height={50} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip formatter={(v) => `${v} hrs`} />
                    <Bar dataKey="hours" name="Engineering Hours" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="saas-card p-5">
              <h3 className="text-base font-bold text-slate-900">Module Complexity Distribution</h3>
              <p className="text-xs text-slate-500 mb-4">Count of Low, Medium, and High complexity modules</p>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={complexityChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={78}
                      paddingAngle={4}
                    >
                      {complexityChartData.map((entry) => (
                        <Cell key={entry.name} fill={COMPLEXITY_COLORS[entry.name] || '#64748b'} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="saas-card p-5">
              <h3 className="text-base font-bold text-slate-900">Client Budget vs. Estimated Cost ({cur})</h3>
              <p className="text-xs text-slate-500 mb-4">Direct feasibility comparison against estimated range</p>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={budgetComparisonChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip formatter={(v) => formatCurrency(v, cur)} />
                    <Bar dataKey="amount" name="Amount" radius={[8, 8, 0, 0]}>
                      {budgetComparisonChartData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={idx === 0 ? '#0b192e' : idx === 2 ? '#2563eb' : '#06b6d4'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* 6 & 7. Module-wise Effort & Cost Breakdown Table */}
          <div className="saas-card overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Module-wise Complexity, Effort &amp; Cost Breakdown
                </h2>
                <p className="text-xs text-slate-500">
                  Formula: Module Cost = (Base Hours × Complexity Multiplier) × Applicable Hourly Rate
                </p>
              </div>
              <span className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                Subtotal: {est.total_engineering_hours} hrs · {formatCurrency(est.module_cost_subtotal, cur)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Module</th>
                    <th className="px-4 py-3 font-semibold">Complexity</th>
                    <th className="px-4 py-3 font-semibold">Hours</th>
                    <th className="px-4 py-3 font-semibold">Rate Applied</th>
                    <th className="px-4 py-3 font-semibold">Required Skills</th>
                    <th className="px-4 py-3 font-semibold">Module Cost</th>
                    <th className="px-4 py-3 font-semibold">Complexity Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {est.modules.map((m) => (
                    <tr key={m.module_key} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-bold text-slate-900">
                        <div>{m.module_name}</div>
                        <div className="text-[11px] font-normal text-slate-500">
                          {m.category}
                          {m.is_optional_confirmed && (
                            <span className="ml-1.5 rounded bg-cyanbrand-50 px-1.5 py-0.5 text-[10px] font-semibold text-cyanbrand-600">
                              Confirmed Optional
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={m.complexity} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-semibold text-slate-800">
                        {m.estimated_hours} hrs
                        <div className="text-[10px] font-normal text-slate-400">
                          {m.base_hours}h × {m.complexity_multiplier}x
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                        {formatCurrency(m.hourly_rate, cur)}/hr
                        <div className="text-[10px] text-slate-400">{m.rate_role}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1 max-w-[180px]">
                          {(m.required_skills || []).map((sk) => (
                            <span key={sk} className="rounded bg-electric-50 px-1.5 py-0.5 text-[10px] font-semibold text-electric-700">
                              {sk}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-bold text-slate-900">
                        {formatCurrency(m.estimated_cost, cur)}
                      </td>
                      <td className="px-4 py-3 text-slate-600 min-w-[200px]">{m.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {est.contingency_amount > 0 && (
              <div className="bg-slate-50 border-t border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-slate-800">
                    Separate Contingency &amp; Risk Allowance ({est.contingency_percent}%):{' '}
                  </span>
                  <span className="text-slate-600">{est.contingency_reason}</span>
                </div>
                <span className="font-extrabold text-navy-900">
                  +{formatCurrency(est.contingency_amount, cur)}
                </span>
              </div>
            )}
          </div>

          {/* 9. WHY THIS BUDGET? */}
          <div className="saas-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-electric-600" />
                <h2 className="text-lg font-bold text-slate-900">Why This Budget?</h2>
              </div>
              <span className="text-xs text-slate-500">
                Distinguishes deterministic calculated cost drivers from AI-generated explanatory insights
              </span>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {(est.why_this_budget || []).map((f, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl border p-4 text-xs space-y-1.5 ${
                    f.source_type === 'ai_insight'
                      ? 'border-electric-200 bg-electric-50/40'
                      : 'border-slate-200 bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-slate-900">{f.factor_name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase shrink-0 ${
                        f.source_type === 'ai_insight'
                          ? 'bg-electric-100 text-electric-700'
                          : 'bg-navy-900 text-white'
                      }`}
                    >
                      {f.source_type === 'ai_insight' ? 'AI Insight' : 'Calculated'}
                    </span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">{f.reason}</p>
                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>
                      Affected Module: <strong className="text-slate-700">{f.affected_module}</strong>
                    </span>
                    {(f.additional_hours > 0 || f.additional_cost > 0) && (
                      <span className="font-bold text-electric-700">
                        {f.additional_hours > 0 ? `+${f.additional_hours} hrs · ` : ''}
                        {formatCurrency(f.additional_cost, cur)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 10. Missing Requirements Detection (Interactive Confirmation) */}
          <div className="saas-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <HelpCircle className="h-5 w-5 text-amber-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Missing &amp; Unclear Requirements Detection
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Unmentioned features are never silently included in the official estimate. Check items below to confirm and recalculate.
                </p>
              </div>
              {est.missing_requirements?.some((m) => m.suggested_module_key) && (
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => handleGenerateEstimate(confirmedOptional)}
                  className="btn-cyan text-xs shrink-0"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${generating ? 'animate-spin' : ''}`} />
                  Recalculate with Confirmed Items ({confirmedOptional.length})
                </button>
              )}
            </div>

            {!est.missing_requirements?.length ? (
              <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
                No major missing requirement gaps detected for this scope.
              </p>
            ) : (
              <div className="space-y-2.5">
                {est.missing_requirements.map((mr, idx) => {
                  const isChecked =
                    mr.suggested_module_key && confirmedOptional.includes(mr.suggested_module_key)
                  return (
                    <div
                      key={idx}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
                    >
                      <div className="flex items-start gap-3">
                        {mr.suggested_module_key ? (
                          <input
                            type="checkbox"
                            checked={Boolean(isChecked)}
                            onChange={() => toggleOptionalModule(mr.suggested_module_key)}
                            className="mt-1 rounded border-slate-300 text-electric-600"
                            aria-label={`Confirm ${mr.title}`}
                          />
                        ) : (
                          <AlertTriangle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                        )}
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-900">{mr.title}</span>
                            <StatusBadge status={mr.severity} />
                          </div>
                          <p className="mt-1 text-slate-600">{mr.impact_explanation}</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-bold text-slate-900">
                          +{mr.potential_additional_hours} hrs
                        </div>
                        <div className="text-[11px] font-semibold text-electric-700">
                          ~+{formatCurrency(mr.potential_additional_cost, cur)}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* 13. AI Recommendations */}
          <div className="saas-card p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Lightbulb className="h-5 w-5 text-amber-500" />
              <h2 className="text-base font-bold text-slate-900">AI &amp; Feasibility Recommendations</h2>
            </div>
            <ul className="space-y-2 text-xs text-slate-700">
              {(est.ai_recommendations || []).map((rec, i) => (
                <li key={i} className="flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5">
                  <Layers className="h-4 w-4 text-electric-600 shrink-0 mt-0.5" />
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : null}

      {/* Configurable Hourly Rates & Estimation Parameters Modal */}
      <Modal
        open={configModalOpen}
        onClose={() => setConfigModalOpen(false)}
        title="Configure Hourly Rates & Estimation Parameters"
        subtitle="Adjust developer/resource rates, daily capacity, parallel factor, and contingency % for this project."
        maxWidth="max-w-2xl"
      >
        {configDraft && (
          <form onSubmit={handleSaveConfig} className="space-y-4">
            {configError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
                {configError}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              {[
                { key: 'frontend_rate', label: `Frontend Rate (${configDraft.currency}/hr)` },
                { key: 'backend_rate', label: `Backend Rate (${configDraft.currency}/hr)` },
                { key: 'database_rate', label: `Database Rate (${configDraft.currency}/hr)` },
                { key: 'integration_rate', label: `API / Payment Integration Rate (${configDraft.currency}/hr)` },
                { key: 'ui_ux_rate', label: `UI/UX Design Rate (${configDraft.currency}/hr)` },
                { key: 'qa_devops_rate', label: `QA & Deployment Rate (${configDraft.currency}/hr)` },
              ].map((item) => (
                <div key={item.key}>
                  <label className="block font-semibold text-slate-700 mb-1">{item.label}</label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={configDraft.hourly_rates[item.key] ?? 0}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        hourly_rates: {
                          ...configDraft.hourly_rates,
                          [item.key]: e.target.value,
                        },
                      })
                    }
                    className="input-field"
                  />
                </div>
              ))}
            </div>

            <div className="grid sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-100">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Hours / Working Day</label>
                <input
                  type="number"
                  min="2"
                  max="12"
                  step="0.5"
                  required
                  value={configDraft.hours_per_working_day}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, hours_per_working_day: e.target.value })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Parallel Team Factor</label>
                <input
                  type="number"
                  min="1"
                  max="4"
                  step="0.05"
                  required
                  value={configDraft.parallel_team_factor}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, parallel_team_factor: e.target.value })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Base Contingency (%)</label>
                <input
                  type="number"
                  min="0"
                  max="35"
                  step="1"
                  required
                  value={configDraft.contingency_percent}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, contingency_percent: e.target.value })
                  }
                  className="input-field"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button type="button" onClick={() => setConfigModalOpen(false)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={savingConfig} className="btn-primary">
                {savingConfig ? 'Saving...' : 'Save Rates & Recalculate'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
