import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Bell, Check, CheckCheck, RefreshCw } from 'lucide-react'
import { notificationsAPI } from '../services/api'
import { useRealtimeSync } from '../hooks/useRealtimeSync'
import EmptyState from '../components/common/EmptyState'
import { extractErrorMessage, formatDateTime } from '../utils/formatters'
import { getNotificationGroup, getNotificationMeta } from '../utils/notificationMeta'

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'messages', label: 'Messages' },
  { id: 'proposals', label: 'New Proposals' },
  { id: 'approvals', label: 'Feature Approvals' },
  { id: 'scope', label: 'Scope Changes' },
  { id: 'projects', label: 'Project Updates' },
]

export default function NotificationsPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState([])
  const [unread, setUnread] = useState(0)
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')

  const notifyLayoutSync = () => {
    window.dispatchEvent(new CustomEvent('briefready:notifications-updated'))
  }

  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true)
    setError('')
    try {
      const data = await notificationsAPI.list()
      setItems(data.items || [])
      setUnread(data.unread_count || 0)
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load notifications.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load(true)
  }, [load])

  useRealtimeSync(null, () => {
    load(false)
  })

  const handleMarkAll = async () => {
    setError('')
    try {
      await notificationsAPI.markAllRead()
      setItems((prev) => prev.map((item) => ({ ...item, is_read: true })))
      setUnread(0)
      notifyLayoutSync()
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not mark notifications as read.'))
    }
  }

  const markSingleReadLocallyAndApi = async (n) => {
    if (n.is_read) return
    await notificationsAPI.markRead(n.id)
    setItems((prev) => prev.map((item) => (item.id === n.id ? { ...item, is_read: true } : item)))
    setUnread((prev) => Math.max(0, prev - 1))
    notifyLayoutSync()
  }

  const handleMarkOnly = async (e, n) => {
    e.stopPropagation()
    if (n.is_read || busyId) return
    setBusyId(n.id)
    setError('')
    try {
      await markSingleReadLocallyAndApi(n)
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not update notification status.'))
    } finally {
      setBusyId('')
    }
  }

  const handleOpenNotification = async (n) => {
    const meta = getNotificationMeta(n)
    try {
      if (!n.is_read) {
        await markSingleReadLocallyAndApi(n)
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not update notification status.'))
    }
    navigate(meta.targetLink)
  }

  const filterCounts = useMemo(() => {
    const counts = {
      all: items.length,
      unread: items.filter((n) => !n.is_read).length,
      messages: 0,
      proposals: 0,
      approvals: 0,
      scope: 0,
      projects: 0,
    }
    for (const item of items) {
      const grp = getNotificationGroup(item)
      if (counts[grp] !== undefined) counts[grp] += 1
    }
    return counts
  }, [items])

  const filteredItems = useMemo(() => {
    if (filter === 'all') return items
    if (filter === 'unread') return items.filter((n) => !n.is_read)
    return items.filter((n) => getNotificationGroup(n) === filter)
  }, [items, filter])

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900">Notifications</h1>
            {unread > 0 && (
              <span className="rounded-full bg-electric-600 px-2.5 py-0.5 text-xs font-bold text-white">
                {unread} unread
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Track unread messages, new proposals, pending approvals, scope changes, and project updates.
          </p>
        </div>
        {unread > 0 && (
          <button type="button" onClick={handleMarkAll} className="btn-secondary text-xs self-start sm:self-auto">
            <CheckCheck className="h-4 w-4 text-electric-600" />
            Mark all as read ({unread})
          </button>
        )}
      </div>

      {/* Category Filters */}
      {!loading && items.length > 0 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Notification category filters">
          {FILTERS.map((tab) => {
            const active = filter === tab.id
            const count = filterCounts[tab.id] ?? 0
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? 'border-electric-600 bg-electric-600 text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <span>{error}</span>
          <button type="button" onClick={() => load(true)} className="btn-secondary text-xs py-1.5 self-start">
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="saas-card flex h-52 flex-col items-center justify-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-electric-600 border-t-transparent" />
          <p className="text-xs font-medium text-slate-500">Loading your notifications...</p>
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="You are all caught up. Alerts for unread messages, new proposals, pending approvals, and project updates will appear here."
          action={
            <button type="button" onClick={() => navigate('/dashboard')} className="btn-primary text-xs">
              Back to Dashboard
            </button>
          }
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications in this category"
          description="Try switching filters to view your other notifications."
          action={
            <button type="button" onClick={() => setFilter('all')} className="btn-secondary text-xs">
              Show All Notifications
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredItems.map((n) => {
            const meta = getNotificationMeta(n)
            const CategoryIcon = meta.icon
            return (
              <div
                key={n.id}
                role="button"
                tabIndex={0}
                onClick={() => handleOpenNotification(n)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    handleOpenNotification(n)
                  }
                }}
                className={`saas-card w-full cursor-pointer p-4 transition-all hover:border-electric-300 hover:shadow-elevated focus:outline-none focus:ring-2 focus:ring-electric-500/40 ${
                  !n.is_read
                    ? 'border-l-4 border-l-electric-600 border-electric-200 bg-electric-50/40'
                    : 'bg-white opacity-90 hover:opacity-100'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.iconClass}`}
                  >
                    <CategoryIcon className="h-5 w-5" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        {!n.is_read ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-electric-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            <span className="h-1.5 w-1.5 rounded-full bg-white" />
                            Unread
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                            Read
                          </span>
                        )}
                      </div>

                      <span className="text-[11px] font-medium text-slate-400">
                        {formatDateTime(n.created_at)}
                      </span>
                    </div>

                    <h2 className={`mt-1.5 text-sm ${!n.is_read ? 'font-bold text-slate-900' : 'font-semibold text-slate-800'}`}>
                      {n.title}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{n.message}</p>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-electric-600">
                        Open details <ArrowRight className="h-3.5 w-3.5" />
                      </span>

                      {!n.is_read && (
                        <button
                          type="button"
                          disabled={busyId === n.id}
                          onClick={(e) => handleMarkOnly(e, n)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition"
                        >
                          <Check className="h-3 w-3 text-emerald-600" />
                          {busyId === n.id ? 'Updating...' : 'Mark as read'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
