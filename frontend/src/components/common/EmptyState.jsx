import React from 'react'

export default function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
  className = '',
}) {
  return (
    <div
      className={`${
        compact
          ? 'rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-7'
          : 'saas-card px-6 py-12'
      } flex flex-col items-center justify-center text-center transition-colors ${className}`}
    >
      {Icon && (
        <div
          className={`${
            compact ? 'mb-3 h-10 w-10 rounded-xl' : 'mb-4 h-12 w-12 rounded-2xl'
          } flex items-center justify-center bg-electric-50 text-electric-600`}
        >
          <Icon className={compact ? 'h-5 w-5' : 'h-6 w-6'} />
        </div>
      )}
      <h3 className={`${compact ? 'text-sm' : 'text-base'} font-bold text-slate-900`}>{title}</h3>
      {description && (
        <p className={`mt-1.5 max-w-md ${compact ? 'text-xs' : 'text-sm'} text-slate-500 leading-relaxed`}>
          {description}
        </p>
      )}
      {action && <div className={compact ? 'mt-3.5' : 'mt-5'}>{action}</div>}
    </div>
  )
}
