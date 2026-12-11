import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Briefcase,
  CheckCircle2,
  ExternalLink,
  Paperclip,
  Plus,
  Search,
  Send,
  Trash2,
  User,
  Users,
} from 'lucide-react'
import { freelancersAPI, projectRequestsAPI } from '../services/api'
import Modal from '../components/common/Modal'
import StatusBadge from '../components/common/StatusBadge'
import EmptyState from '../components/common/EmptyState'
import { extractErrorMessage } from '../utils/formatters'

const INITIAL_REQUEST = {
  project_title: '',
  project_description: '',
  detailed_requirements: '',
  required_skills_text: '',
  expected_deliverables: [''],
  currency: '₹',
  budget: 15000,
  expected_deadline: '',
  attachments: [],
}

export default function FindFreelancersPage() {
  const navigate = useNavigate()
  const [freelancers, setFreelancers] = useState([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [skillFilter, setSkillFilter] = useState('')
  const [minExp, setMinExp] = useState('')
  const [availability, setAvailability] = useState('all')
  const [error, setError] = useState('')

  const [profileModal, setProfileModal] = useState(null)
  const [requestTarget, setRequestTarget] = useState(null)
  const [reqForm, setReqForm] = useState(INITIAL_REQUEST)
  const [modalError, setModalError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [successMsg, setSuccessMsg] = useState('')

  const loadFreelancers = async (overrides = {}) => {
    setLoading(true)
    setError('')
    try {
      const params = {
        q: overrides.q ?? q,
        skill: overrides.skill ?? skillFilter,
        min_experience: (overrides.minExp ?? minExp) ? Number(overrides.minExp ?? minExp) : undefined,
        availability: overrides.availability ?? availability,
      }
      const list = await freelancersAPI.list(params)
      setFreelancers(list)
    } catch (err) {
      setError(extractErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadFreelancers()
  }, [])

  const handleFilterSubmit = (e) => {
    e.preventDefault()
    loadFreelancers()
  }

  const openRequestModal = (fl) => {
    const defaultDate = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10)
    setModalError('')
    setReqForm({
      ...INITIAL_REQUEST,
      required_skills_text: (fl.skills || []).slice(0, 4).join(', '),
      expected_deadline: defaultDate,
    })
    setRequestTarget(fl)
    setProfileModal(null)
  }

  const handleFileAttach = async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 5)
    setModalError('')
    const settled = await Promise.allSettled(
      files.map(
        (file) =>
          new Promise((resolve, reject) => {
            if (file.size > 2_000_000) {
              reject(new Error(`File "${file.name}" exceeds 2 MB limit (to stay within MongoDB document limits).`))
              return
            }
            const reader = new FileReader()
            reader.onload = () =>
              resolve({
                filename: file.name,
                content_type: file.type || 'application/octet-stream',
                size_bytes: file.size,
                data_base64: String(reader.result || ''),
              })
            reader.onerror = () => reject(new Error(`Failed to read ${file.name}`))
            reader.readAsDataURL(file)
          })
      )
    )

    const errors = settled.filter((r) => r.status === 'rejected').map((r) => r.reason?.message).filter(Boolean)
    const encoded = settled.filter((r) => r.status === 'fulfilled').map((r) => r.value)
    if (errors.length > 0) {
      setModalError(errors[0])
    }
    if (encoded.length > 0) {
      setReqForm((prev) => ({
        ...prev,
        attachments: [...prev.attachments, ...encoded].slice(0, 5),
      }))
    }
    e.target.value = ''
  }

  const handleSendRequest = async (e) => {
    e.preventDefault()
    if (!requestTarget || submitting) return
    if (reqForm.project_title.trim().length < 2) {
      setModalError('Project title must be at least 2 characters.')
      return
    }
    if (reqForm.project_description.trim().length < 10) {
      setModalError('Project description must be at least 10 characters.')
      return
    }
    if (reqForm.detailed_requirements.trim().length < 5) {
      setModalError('Detailed requirements must be at least 5 characters.')
      return
    }
    setSubmitting(true)
    setModalError('')
    setError('')
    try {
      await projectRequestsAPI.create({
        freelancer_id: requestTarget.id,
        project_title: reqForm.project_title.trim(),
        project_description: reqForm.project_description.trim(),
        detailed_requirements: reqForm.detailed_requirements.trim(),
        required_skills: reqForm.required_skills_text
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        expected_deliverables: reqForm.expected_deliverables.map((d) => d.trim()).filter(Boolean),
        currency: reqForm.currency,
        budget: Number(reqForm.budget),
        expected_deadline: reqForm.expected_deadline,
        attachments: reqForm.attachments,
      })
      setRequestTarget(null)
      setSuccessMsg(
        `Project request sent to ${requestTarget.name}! Status is Pending until they accept.`
      )
    } catch (err) {
      setModalError(extractErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Find Freelancers</h1>
        <p className="text-sm text-slate-500">
          Browse registered freelancers, inspect their skills &amp; availability, and send a structured project request.
        </p>
      </div>

      {successMsg && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {successMsg}
          </span>
          <button
            type="button"
            onClick={() => navigate('/client/requests')}
            className="text-xs font-bold text-emerald-700 underline"
          >
            View My Project Requests →
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <form onSubmit={handleFilterSubmit} className="saas-card p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name, title, or skills..."
            className="input-field pl-10"
          />
        </div>
        <input
          type="text"
          value={skillFilter}
          onChange={(e) => setSkillFilter(e.target.value)}
          placeholder="Filter technology (e.g. React)"
          className="input-field"
        />
        <select
          value={minExp}
          onChange={(e) => setMinExp(e.target.value)}
          className="input-field"
        >
          <option value="">Any Experience</option>
          <option value="1">1+ years</option>
          <option value="3">3+ years</option>
          <option value="5">5+ years</option>
        </select>
        <div className="flex gap-2">
          <select
            value={availability}
            onChange={(e) => setAvailability(e.target.value)}
            className="input-field"
          >
            <option value="all">All Availability</option>
            <option value="available">Available</option>
            <option value="part_time">Part-Time</option>
            <option value="busy">Busy</option>
          </select>
          <button type="submit" className="btn-primary px-4 shrink-0">
            Search
          </button>
        </div>
      </form>

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-electric-600 border-t-transparent" />
        </div>
      ) : freelancers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No matching freelancers found"
          description="Try clearing your technology or experience filters, or wait for freelancers to register on BriefReady."
        />
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {freelancers.map((fl) => (
            <div key={fl.id} className="saas-card p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 font-bold text-white shrink-0">
                      {fl.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{fl.name}</h3>
                      <p className="text-xs text-slate-500">{fl.title || 'Independent Developer'}</p>
                    </div>
                  </div>
                  <StatusBadge status={fl.availability} />
                </div>

                <p className="mt-3 text-xs text-slate-600 line-clamp-2">
                  {fl.experience || fl.bio || 'Registered freelancer ready for project collaboration.'}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(fl.skills || []).slice(0, 6).map((s) => (
                    <span
                      key={s}
                      className="rounded-lg bg-electric-50 px-2.5 py-0.5 text-[11px] font-semibold text-electric-700"
                    >
                      {s}
                    </span>
                  ))}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                  <div>
                    <span className="text-slate-400">Experience</span>
                    <div className="font-bold text-slate-800">{fl.experience_years} yr(s)</div>
                  </div>
                  <div>
                    <span className="text-slate-400">Projects</span>
                    <div className="font-bold text-slate-800">
                      {fl.completed_projects_count} done · {fl.active_projects_count} active
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setProfileModal(fl)}
                  className="btn-secondary flex-1 text-xs py-2"
                >
                  <User className="h-3.5 w-3.5" />
                  View Profile
                </button>
                <button
                  type="button"
                  onClick={() => openRequestModal(fl)}
                  className="btn-primary flex-1 text-xs py-2"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send Request
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Freelancer Profile Modal */}
      <Modal
        open={Boolean(profileModal)}
        onClose={() => setProfileModal(null)}
        title={profileModal?.name || 'Freelancer Profile'}
        subtitle={profileModal?.title || 'Registered Freelancer'}
      >
        {profileModal && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={profileModal.availability} />
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                {profileModal.experience_years} years experience
              </span>
              {profileModal.portfolio_url && (
                <a
                  href={profileModal.portfolio_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-electric-600 hover:underline"
                >
                  Portfolio <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            <div className="rounded-xl bg-slate-50 p-4 space-y-2">
              <div className="font-bold text-slate-800">Experience &amp; Bio</div>
              <p className="text-slate-600 leading-relaxed">
                {profileModal.experience}
                {profileModal.bio ? ` — ${profileModal.bio}` : ''}
              </p>
            </div>

            <div>
              <div className="font-bold text-slate-800 mb-2">Skills &amp; Technologies</div>
              <div className="flex flex-wrap gap-1.5">
                {(profileModal.skills || []).map((s) => (
                  <span
                    key={s}
                    className="rounded-lg bg-electric-50 px-2.5 py-1 font-semibold text-electric-700"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button type="button" onClick={() => setProfileModal(null)} className="btn-secondary">
                Close
              </button>
              <button
                type="button"
                onClick={() => openRequestModal(profileModal)}
                className="btn-primary"
              >
                <Send className="h-4 w-4" />
                Send Project Request
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Send Project Request Modal */}
      <Modal
        open={Boolean(requestTarget)}
        onClose={() => !submitting && setRequestTarget(null)}
        title={`Send Project Request to ${requestTarget?.name || ''}`}
        subtitle="Provide your requirements, budget, and expected deadline. The project starts once the freelancer accepts."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSendRequest} className="space-y-4">
          {modalError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
              {modalError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Project Title</label>
            <input
              type="text"
              required
              value={reqForm.project_title}
              onChange={(e) => setReqForm({ ...reqForm, project_title: e.target.value })}
              placeholder="e.g., Custom E-Commerce Storefront"
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Project Description</label>
            <textarea
              rows={2}
              required
              minLength={10}
              value={reqForm.project_description}
              onChange={(e) => setReqForm({ ...reqForm, project_description: e.target.value })}
              placeholder="High-level summary of what you want built..."
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Detailed Requirements (used by AI Brief Generator)
            </label>
            <textarea
              rows={4}
              required
              minLength={5}
              value={reqForm.detailed_requirements}
              onChange={(e) => setReqForm({ ...reqForm, detailed_requirements: e.target.value })}
              placeholder="Describe pages, user flows, integrations, mobile compatibility, etc."
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Required Skills (comma-separated)
            </label>
            <input
              type="text"
              value={reqForm.required_skills_text}
              onChange={(e) => setReqForm({ ...reqForm, required_skills_text: e.target.value })}
              placeholder="React, FastAPI, MongoDB"
              className="input-field"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700">Expected Deliverables</label>
              <button
                type="button"
                onClick={() =>
                  setReqForm({
                    ...reqForm,
                    expected_deliverables: [...reqForm.expected_deliverables, ''],
                  })
                }
                className="text-xs font-semibold text-electric-600 hover:underline inline-flex items-center gap-1"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
            <div className="space-y-2">
              {reqForm.expected_deliverables.map((d, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={d}
                    onChange={(e) => {
                      const next = [...reqForm.expected_deliverables]
                      next[idx] = e.target.value
                      setReqForm({ ...reqForm, expected_deliverables: next })
                    }}
                    placeholder="e.g., Responsive storefront & shopping cart"
                    className="input-field py-2 text-xs"
                  />
                  <button
                    type="button"
                    aria-label={`Remove expected deliverable ${idx + 1}`}
                    onClick={() =>
                      setReqForm({
                        ...reqForm,
                        expected_deliverables: reqForm.expected_deliverables.filter((_, i) => i !== idx),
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

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Currency</label>
              <select
                value={reqForm.currency}
                onChange={(e) => setReqForm({ ...reqForm, currency: e.target.value })}
                className="input-field"
              >
                <option value="₹">₹ (INR)</option>
                <option value="$">$ (USD)</option>
                <option value="€">€ (EUR)</option>
                <option value="£">£ (GBP)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Budget</label>
              <input
                type="number"
                required
                min="0"
                step="any"
                value={reqForm.budget}
                onChange={(e) => setReqForm({ ...reqForm, budget: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Expected Deadline</label>
              <input
                type="date"
                required
                value={reqForm.expected_deadline}
                onChange={(e) => setReqForm({ ...reqForm, expected_deadline: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Optional File Attachments (max 5 files, 2 MB each)
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs text-slate-600 hover:border-electric-400">
              <Paperclip className="h-4 w-4 text-electric-600" />
              <span>Attach specification PDF, wireframe, or brief document</span>
              <input type="file" multiple onChange={handleFileAttach} className="hidden" />
            </label>
            {reqForm.attachments.length > 0 && (
              <div className="mt-2 space-y-1">
                {reqForm.attachments.map((a, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-lg bg-slate-100 px-3 py-1.5 text-xs"
                  >
                    <span className="truncate">{a.filename}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setReqForm({
                          ...reqForm,
                          attachments: reqForm.attachments.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-rose-600 hover:underline ml-2"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setRequestTarget(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-primary">
              <Send className="h-4 w-4" />
              {submitting ? 'Sending...' : 'Send Project Request'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
