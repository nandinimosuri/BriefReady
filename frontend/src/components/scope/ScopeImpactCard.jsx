import React from 'react'
import { AlertTriangle, ArrowRight, Calendar, CheckCircle2, Coins, Layers } from 'lucide-react'
import { formatCurrency, formatDate } from '../../utils/formatters'
import StatusBadge from '../common/StatusBadge'

export default function ScopeImpactCard({ impact, compact = false }) {
  if (!impact) return null
  const { currency } = impact

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-navy-800">
            Scope Impact Analyzer
          </span>
          <StatusBadge status={impact.overall_impact_level} />
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
            impact.is_estimate
              ? 'bg-amber-100 text-amber-800'
              : 'bg-emerald-100 text-emerald-800'
          }`}
        >
          {impact.is_estimate ? (
            <AlertTriangle className="h-3 w-3" />
          ) : (
            <CheckCircle2 className="h-3 w-3" />
          )}
          {impact.is_estimate ? 'ESTIMATE ONLY' : 'APPLIED TO SCOPE'}
        </span>
      </div>

      <div className={`grid gap-3 ${compact ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 md:grid-cols-3'}`}>
        {/* Budget Impact */}
        <div className="rounded-xl bg-white border border-slate-200/80 p-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Coins className="h-3.5 w-3.5 text-electric-600" />
            <span>{impact.is_estimate ? 'Estimated Budget' : 'Updated Budget'}</span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5 text-sm">
            <span className="text-slate-500">{formatCurrency(impact.current_budget, currency)}</span>
            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-bold text-slate-900">
              {formatCurrency(impact.estimated_updated_budget, currency)}
            </span>
          </div>
          <p className="mt-1 text-xs font-semibold text-electric-600">
            +{formatCurrency(impact.additional_cost, currency)} ({impact.budget_increase_percent}%)
          </p>
        </div>

        {/* Timeline / Deadline Impact */}
        <div className="rounded-xl bg-white border border-slate-200/80 p-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Calendar className="h-3.5 w-3.5 text-cyanbrand-600" />
            <span>{impact.is_estimate ? 'Estimated Deadline' : 'Updated Deadline'}</span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5 text-sm">
            <span className="text-slate-500">{impact.current_duration_days}d</span>
            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-bold text-slate-900">{impact.estimated_updated_duration_days}d</span>
          </div>
          <p className="mt-1 text-xs font-semibold text-cyanbrand-600">
            +{impact.additional_days} day(s) → {formatDate(impact.estimated_updated_deadline)}
          </p>
        </div>

        {/* Deliverables Impact */}
        <div className="rounded-xl bg-white border border-slate-200/80 p-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Layers className="h-3.5 w-3.5 text-navy-700" />
            <span>Additional Deliverables</span>
          </div>
          <p className="mt-1.5 text-lg font-bold text-slate-900">
            +{impact.additional_deliverables_count}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 truncate">
            {impact.additional_deliverables?.map((d) => d.title).join(', ') || 'None added'}
          </p>
        </div>
      </div>

      <p className="mt-2.5 text-[11px] text-slate-500">{impact.estimate_label}</p>
    </div>
  )
}
