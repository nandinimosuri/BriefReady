import {
  Bell,
  CheckCircle2,
  ClipboardList,
  GitBranch,
  Inbox,
  Lightbulb,
  MessageCircleQuestion,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'

const META_MAP = {
  new_message: {
    group: 'messages',
    label: 'Unread Message',
    badgeClass: 'bg-electric-50 text-electric-700 border-electric-200',
    iconClass: 'bg-electric-50 text-electric-600',
    icon: MessageSquare,
    fallbackLink: '/messages',
  },
  new_proposal: {
    group: 'proposals',
    label: 'New Proposal',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    iconClass: 'bg-amber-50 text-amber-600',
    icon: ClipboardList,
    fallbackLink: '/proposals',
  },
  idea_suggested: {
    group: 'proposals',
    label: 'New Idea Proposal',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    iconClass: 'bg-amber-50 text-amber-600',
    icon: Lightbulb,
    fallbackLink: '/ideas',
  },
  initial_scope_shared: {
    group: 'approvals',
    label: 'Pending Approval',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    iconClass: 'bg-amber-50 text-amber-600',
    icon: ShieldCheck,
    fallbackLink: '/client-portal',
  },
  proposal_approved: {
    group: 'approvals',
    label: 'Approval Update',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    iconClass: 'bg-emerald-50 text-emerald-600',
    icon: CheckCircle2,
    fallbackLink: '/versions',
  },
  initial_scope_approved: {
    group: 'approvals',
    label: 'Scope Approved',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    iconClass: 'bg-emerald-50 text-emerald-600',
    icon: CheckCircle2,
    fallbackLink: '/versions',
  },
  proposal_rejected: {
    group: 'approvals',
    label: 'Proposal Declined',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    iconClass: 'bg-rose-50 text-rose-600',
    icon: ShieldCheck,
    fallbackLink: '/proposals',
  },
  idea_decided: {
    group: 'approvals',
    label: 'Idea Decision',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    iconClass: 'bg-emerald-50 text-emerald-600',
    icon: Lightbulb,
    fallbackLink: '/ideas',
  },
  modification_requested: {
    group: 'scope',
    label: 'Scope Change Request',
    badgeClass: 'bg-cyanbrand-50 text-cyanbrand-600 border-cyanbrand-100',
    iconClass: 'bg-cyanbrand-50 text-cyanbrand-600',
    icon: GitBranch,
    fallbackLink: '/proposals',
  },
  initial_scope_revision_requested: {
    group: 'scope',
    label: 'Scope Revision',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    iconClass: 'bg-rose-50 text-rose-600',
    icon: GitBranch,
    fallbackLink: '/brief-generator',
  },
  scope_updated: {
    group: 'scope',
    label: 'Scope Updated',
    badgeClass: 'bg-electric-50 text-electric-700 border-electric-200',
    iconClass: 'bg-electric-50 text-electric-600',
    icon: GitBranch,
    fallbackLink: '/versions',
  },
  new_project_request: {
    group: 'projects',
    label: 'Project Request',
    badgeClass: 'bg-electric-50 text-electric-700 border-electric-200',
    iconClass: 'bg-electric-50 text-electric-600',
    icon: Inbox,
    fallbackLink: '/freelancer/requests',
  },
  request_accepted: {
    group: 'projects',
    label: 'Project Update',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    iconClass: 'bg-emerald-50 text-emerald-600',
    icon: CheckCircle2,
    fallbackLink: '/projects',
  },
  request_rejected: {
    group: 'projects',
    label: 'Request Declined',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    iconClass: 'bg-rose-50 text-rose-600',
    icon: Inbox,
    fallbackLink: '/client/requests',
  },
  clarification_asked: {
    group: 'projects',
    label: 'Clarification Needed',
    badgeClass: 'bg-cyanbrand-50 text-cyanbrand-600 border-cyanbrand-100',
    iconClass: 'bg-cyanbrand-50 text-cyanbrand-600',
    icon: MessageCircleQuestion,
    fallbackLink: '/clarifications',
  },
  clarification_answered: {
    group: 'projects',
    label: 'Clarification Answered',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    iconClass: 'bg-emerald-50 text-emerald-600',
    icon: MessageCircleQuestion,
    fallbackLink: '/clarifications',
  },
  risk_action_updated: {
    group: 'projects',
    label: 'Project Risk Update',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    iconClass: 'bg-amber-50 text-amber-600',
    icon: ShieldAlert,
    fallbackLink: '/risk-analysis',
  },
}

const DEFAULT_META = {
  group: 'projects',
  label: 'Project Update',
  badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  iconClass: 'bg-slate-100 text-slate-600',
  icon: Bell,
  fallbackLink: '/notifications',
}

export function getNotificationMeta(notification) {
  const type = String(notification?.type || '').trim().toLowerCase()
  const base = META_MAP[type] || DEFAULT_META
  return {
    ...base,
    label:
      META_MAP[type]?.label ||
      (type ? type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : DEFAULT_META.label),
    targetLink: notification?.link || base.fallbackLink,
  }
}

export function getNotificationGroup(notification) {
  return getNotificationMeta(notification).group
}
