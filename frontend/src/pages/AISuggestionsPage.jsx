import React, { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Clock, Coins, Lightbulb, RefreshCw, ShieldAlert } from 'lucide-react'
import { briefAPI, projectsAPI } from '../services/api'
import AIBadge from '../components/common/AIBadge'
import ProjectSelectorBar from '../components/common/ProjectSelectorBar'
import { extractErrorMessage, formatCurrency } from '../utils/formatters'

export default function AISuggestionsPage() {
  const { id: routeProjectId } = useParams()
  const navigate = useNavigate()
  const [projects, setProjects] = useState([])
  const [selectedId, setSelectedId] = useState(routeProjectId || '')
  const [project, setProject] = useState(null)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadSuggestions = async (pid) => {
    if (!pid) return
    setLoading(true)
    setError('')
    try {
      const [proj, sug] = await Promise.all([projectsAPI.get(pid), briefAPI.suggestions(pid)])
      setProject(proj)
      setResult(sug)
    } catch (err) {
      setError(extractErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    projectsAPI
      .list({ include_archived: false })
      .then((list) => {
        setProjects(list)
        const activeId = routeProjectId || selectedId || list[0]?.id || ''
        setSelectedId(activeId)
        if (activeId) {
          loadSuggestions(activeId)
        } else {
          setLoading(false)
        }
      })
      .catch((err) => {
        setError(extractErrorMessage(err))
        setLoading(false)
      })
  }, [routeProjectId])

  const handleConvertToProposal = (suggestion) => {
    navigate(`/projects/${selectedId}/proposals`, {
      state: {
        prefillProposal: {
          title: suggestion.title,
          description: suggestion.purpose,
          reason: 'Identified by BriefReady AI Suggestion Assistant as a high-value enhancement outside the initial scope.',
          client_benefits: suggestion.expected_benefit,
          estimated_days: suggestion.estimated_days,
          estimated_cost: suggestion.estimated_cost,
          additional_deliverables: (suggestion.suggested_deliverables || []).map((d) => ({
            title: d.title,
            description: d.description || '',
          })),
          supporting_notes: `Category: ${suggestion.category}. Converted from AI Suggestion Assistant.`,
          ai_suggestion_origin: true,
        },
      },
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          {routeProjectId && (
            <Link to={`/projects/${routeProjectId}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to {project?.name || 'Project'}
            </Link>
          )}
          <h1 className="mt-1 text-2xl font-bold text-slate-900">AI Suggestion Assistant</h1>
          <p className="text-sm text-slate-500">
            Optional enhancements analyzed from your project brief. Convert any suggestion into a formal Feature Proposal.
          </p>
        </div>
        {selectedId && (
          <button type="button" onClick={() => loadSuggestions(selectedId)} disabled={loading} className="btn-secondary text-xs">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh Suggestions
          </button>
        )}
      </div>

      {!routeProjectId && (
        <ProjectSelectorBar
          projects={projects}
          selectedId={selectedId}
          onChange={(pid) => {
            setSelectedId(pid)
            loadSuggestions(pid)
          }}
          emptyActionTo="/freelancer/requests"
          emptyActionLabel="Review Incoming Requests"
        />
      )}

      <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs font-medium text-amber-800">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
        <span>
          Suggestions never automatically modify the official project scope. Convert a suggestion into a Feature Proposal and obtain client approval first.
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-electric-600 border-t-transparent" />
        </div>
      ) : selectedId && result ? (
        <>
          <AIBadge aiMode={result.ai_mode} aiModel={result.ai_model} notice={result.ai_notice} />

          <div className="grid md:grid-cols-2 gap-5">
            {(result.suggestions || []).map((s, idx) => (
              <div key={idx} className="saas-card p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                      <Lightbulb className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{s.title}</h3>
                      <span className="text-[11px] font-semibold text-electric-600">{s.category}</span>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2.5 text-xs text-slate-600">
                    <div>
                      <span className="font-bold text-slate-800">Purpose: </span>
                      {s.purpose}
                    </div>
                    <div>
                      <span className="font-bold text-slate-800">Expected Benefit: </span>
                      {s.expected_benefit}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                      <Clock className="h-3.5 w-3.5 text-cyanbrand-600" />
                      Est. +{s.estimated_days} day(s)
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                      <Coins className="h-3.5 w-3.5 text-electric-600" />
                      Est. +{formatCurrency(s.estimated_cost, project?.currency)}
                    </span>
                  </div>

                  {s.suggested_deliverables?.length > 0 && (
                    <div className="mt-3 rounded-xl bg-slate-50 p-3">
                      <div className="text-[11px] font-bold uppercase text-slate-500 mb-1">
                        Suggested Deliverables
                      </div>
                      <ul className="space-y-1 text-xs text-slate-600">
                        {s.suggested_deliverables.map((d, di) => (
                          <li key={di}>• {d.title}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleConvertToProposal(s)}
                    className="btn-primary w-full text-xs"
                  >
                    Convert to Feature Proposal
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}
