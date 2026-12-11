import React from 'react'

const STATUS_STYLES = {
  // Project statuses
  brief_pending: 'bg-violet-50 text-violet-700 border-violet-200',
  scope_review: 'bg-amber-50 text-amber-700 border-amber-200',
  planning: 'bg-slate-100 text-slate-700 border-slate-200',
  active: 'bg-electric-50 text-electric-700 border-electric-200',
  on_hold: 'bg-amber-50 text-amber-700 border-amber-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  archived: 'bg-slate-100 text-slate-500 border-slate-200',
  // Request statuses
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  accepted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  // Initial scope agreement
  not_shared: 'bg-slate-100 text-slate-600 border-slate-200',
  pending_client_approval: 'bg-amber-50 text-amber-700 border-amber-200',
  revision_requested: 'bg-rose-50 text-rose-700 border-rose-200',
  // Clarifications & Deliverables
  in_progress: 'bg-electric-50 text-electric-700 border-electric-200',
  needs_freelancer_clarification: 'bg-rose-50 text-rose-700 border-rose-200',
  answered: 'bg-cyanbrand-50 text-cyanbrand-600 border-cyanbrand-100',
  applied_to_brief: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  // Proposal statuses
  draft: 'bg-slate-100 text-slate-600 border-slate-200',
  pending_approval: 'bg-amber-50 text-amber-700 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  modification_requested: 'bg-cyanbrand-50 text-cyanbrand-600 border-cyanbrand-100',
  // Availability
  available: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  part_time: 'bg-cyanbrand-50 text-cyanbrand-600 border-cyanbrand-100',
  busy: 'bg-amber-50 text-amber-700 border-amber-200',
  unavailable: 'bg-slate-100 text-slate-500 border-slate-200',
  // Impact levels
  Low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Medium: 'bg-amber-50 text-amber-700 border-amber-200',
  High: 'bg-rose-50 text-rose-700 border-rose-200',
  // Budget Variance & Timeline Feasibility
  'UNDER-SCOPED': 'bg-rose-50 text-rose-700 border-rose-200',
  ALIGNED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  COMFORTABLE: 'bg-electric-50 text-electric-700 border-electric-200',
  UNREALISTIC: 'bg-rose-50 text-rose-700 border-rose-200',
  TIGHT: 'bg-amber-50 text-amber-700 border-amber-200',
  FEASIBLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  // Missing requirement severity
  Critical: 'bg-rose-50 text-rose-700 border-rose-200',
  Important: 'bg-amber-50 text-amber-700 border-amber-200',
  Optional: 'bg-cyanbrand-50 text-cyanbrand-600 border-cyanbrand-100',
  // Risk prediction statuses
  'Low Risk': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Medium Risk': 'bg-amber-50 text-amber-700 border-amber-200',
  'High Risk': 'bg-orange-50 text-orange-700 border-orange-200',
  'Critical Risk': 'bg-rose-50 text-rose-700 border-rose-200',
  open: 'bg-rose-50 text-rose-700 border-rose-200',
  improving: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  worsening: 'bg-rose-50 text-rose-700 border-rose-200',
  stable: 'bg-slate-100 text-slate-600 border-slate-200',
  initial: 'bg-cyanbrand-50 text-cyanbrand-600 border-cyanbrand-100',
  // Idea suggestion statuses
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
}

const LABELS = {
  brief_pending: 'Pending',
  scope_review: 'Under Review',
  planning: 'Planning',
  active: 'In Progress',
  on_hold: 'On Hold',
  completed: 'Completed',
  archived: 'Archived',
  pending: 'Pending',
  accepted: 'Accepted',
  not_shared: 'Not Shared Yet',
  pending_client_approval: 'Awaiting Client Sign-Off',
  revision_requested: 'Revision Requested',
  in_progress: 'In Progress',
  needs_freelancer_clarification: 'Needs Clarification',
  answered: 'Answered',
  applied_to_brief: 'Applied to Brief',
  draft: 'Draft',
  pending_approval: 'Pending Approval',
  approved: 'Approved',
  rejected: 'Rejected',
  modification_requested: 'Modification Requested',
  available: 'Available',
  part_time: 'Part-Time',
  busy: 'Busy',
  unavailable: 'Unavailable',
  open: 'Open',
  improving: 'Improving',
  worsening: 'Worsening',
  stable: 'Stable',
  initial: 'Initial Assessment',
}

export default function StatusBadge({ status, className = '' }) {
  const style = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200'
  const label = LABELS[status] || status
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style} ${className}`}
    >
      {label}
    </span>
  )
}
