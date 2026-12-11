import React from 'react'

export default function DashboardSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading dashboard"
      className="space-y-6 animate-pulse"
    >
      {/* Hero Skeleton */}
      <div className="rounded-3xl border border-violet-200/70 bg-white p-6 sm:p-8 shadow-card">
        <div className="h-5 w-52 rounded-full bg-violet-100" />
        <div className="mt-4 h-8 w-72 sm:w-96 rounded-xl bg-slate-200" />
        <div className="mt-2 h-4 w-64 sm:w-[460px] rounded-lg bg-slate-100" />
        <div className="mt-5 flex flex-wrap gap-3">
          <div className="h-10 w-40 rounded-xl bg-violet-200" />
          <div className="h-10 w-36 rounded-xl bg-slate-100" />
        </div>
      </div>

      {/* Bento Grid Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-5 saas-card p-6 h-40">
          <div className="h-4 w-28 rounded bg-violet-100" />
          <div className="mt-4 h-10 w-24 rounded-lg bg-slate-200" />
          <div className="mt-5 h-2 w-full rounded-full bg-violet-100" />
        </div>
        <div className="md:col-span-4 saas-card p-6 h-40">
          <div className="h-4 w-32 rounded bg-amber-100" />
          <div className="mt-4 h-10 w-20 rounded-lg bg-slate-200" />
          <div className="mt-5 flex gap-2">
            <div className="h-6 w-20 rounded-full bg-slate-100" />
            <div className="h-6 w-20 rounded-full bg-slate-100" />
          </div>
        </div>
        <div className="md:col-span-3 space-y-4">
          <div className="saas-card p-4 h-[72px]" />
          <div className="saas-card p-4 h-[72px]" />
        </div>
      </div>

      {/* Cards Row Skeleton */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 saas-card p-6 h-72 bg-gradient-to-br from-[#1f1047]/90 to-[#311a68]/90" />
        <div className="lg:col-span-5 saas-card p-6 h-72" />
      </div>
      <span className="sr-only">Loading your dashboard...</span>
    </div>
  )
}
