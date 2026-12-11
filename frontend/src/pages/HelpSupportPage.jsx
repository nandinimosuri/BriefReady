import React from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Bell,
  BookOpen,
  Calculator,
  CheckCircle2,
  GitBranch,
  HelpCircle,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function HelpSupportPage() {
  const { user } = useAuth()
  const isFreelancer = String(user?.role || '').trim().toLowerCase() === 'freelancer'

  const workflowSteps = isFreelancer
    ? [
        'Accept incoming client project requests from Incoming Requests.',
        'Generate structured briefs from client requirements in AI Brief Generator.',
        'Send clarification questions and share the Initial Scope Agreement for client sign-off.',
        'Propose additional out-of-scope features with transparent cost and deadline impact.',
        'Track deliverables, project risk signals, and scope versions cleanly.',
      ]
    : [
        'Discover verified freelancers and submit structured project requests with budget & deadlines.',
        'Answer freelancer clarification questions and approve the Initial Scope Agreement (v1.0).',
        'Review additional feature proposals with full cost, budget variance, and deadline impact.',
        'Use Budget Estimator and Risk Prediction to evaluate feasibility and timeline risks.',
        'Collaborate directly in Project Messages and track every version in Scope Management.',
      ]

  const faqs = [
    {
      q: 'How does official project budget and deadline stay protected?',
      a: 'Approved Initial Scope creates Version 1. Official budget and deadlines only change when a Feature Proposal is formally approved by the client, creating a sequential Scope Version.',
    },
    {
      q: 'When are notification badges updated?',
      a: 'Notifications refresh in real time over WebSockets (with REST fallback). Clicking any unread notification opens its linked page and marks it read in the backend automatically.',
    },
    {
      q: 'How do AI Brief Generator and Budget Estimator handle missing API keys?',
      a: 'BriefReady uses transparent deterministic rule-based calculations whenever external LLM providers are unavailable, ensuring repeatable module effort and cost analysis.',
    },
  ]

  return (
    <div className="max-w-4xl space-y-6">
      <div className="rounded-2xl border border-violet-200/80 bg-gradient-to-r from-white via-[#faf8ff] to-[#f1ebff] p-6 shadow-card">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
            <HelpCircle className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Help &amp; Support</h1>
            <p className="mt-1 text-sm text-slate-600">
              Guided workflows, scope rules, and quick links for your{' '}
              {isFreelancer ? 'Freelancer' : 'Client'} workspace.
            </p>
          </div>
        </div>
      </div>

      {/* Role Workflow Guide */}
      <section className="saas-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-violet-600" />
          <h2 className="text-base font-bold text-slate-900">
            {isFreelancer ? 'Freelancer Scope & Delivery Workflow' : 'Client Review & Approval Workflow'}
          </h2>
        </div>
        <ol className="space-y-2.5">
          {workflowSteps.map((step, idx) => (
            <li
              key={step}
              className="flex items-start gap-3 rounded-xl border border-violet-100 bg-lavender-50/60 px-4 py-3 text-xs text-slate-700"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-600 text-[11px] font-bold text-white">
                {idx + 1}
              </span>
              <span className="leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Quick Shortcuts */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          {
            to: isFreelancer ? '/brief-generator' : '/client-portal',
            title: isFreelancer ? 'AI Brief Generator' : 'Feature Approvals',
            desc: isFreelancer ? 'Turn client requests into structured deliverables.' : 'Approve or review proposed scope changes.',
            icon: isFreelancer ? Sparkles : ShieldCheck,
          },
          {
            to: '/budget-estimator',
            title: 'Budget Estimator',
            desc: 'Review module hours, engineering costs, and variance.',
            icon: Calculator,
          },
          {
            to: '/risk-analysis',
            title: 'Risk Prediction',
            desc: 'Monitor budget, deadline, requirement & scope creep risks.',
            icon: ShieldAlert,
          },
          {
            to: isFreelancer ? '/versions' : '/scope-history',
            title: 'Scope Management',
            desc: 'Compare Original Scope vs Updated Versions.',
            icon: GitBranch,
          },
          {
            to: '/messages',
            title: 'Project Messages',
            desc: 'Chat and share files directly inside assigned projects.',
            icon: MessageSquare,
          },
          {
            to: '/notifications',
            title: 'Notifications',
            desc: 'View unread updates, proposals, and approval alerts.',
            icon: Bell,
          },
        ].map((card) => {
          const Icon = card.icon
          return (
            <Link
              key={card.to}
              to={card.to}
              className="saas-card p-4 transition-all hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-elevated flex flex-col justify-between"
            >
              <div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-slate-900">{card.title}</h3>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">{card.desc}</p>
              </div>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-violet-600">
                Open <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          )
        })}
      </section>

      {/* FAQs */}
      <section className="saas-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <h2 className="text-base font-bold text-slate-900">Frequently Asked Questions</h2>
        </div>
        <div className="divide-y divide-violet-50">
          {faqs.map((item) => (
            <div key={item.q} className="py-3.5 first:pt-0 last:pb-0">
              <h3 className="text-xs font-bold text-slate-900">{item.q}</h3>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
