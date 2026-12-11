export function formatCurrency(amount, currency = '₹') {
  const num = Number(amount || 0)
  return `${currency}${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

export function formatDate(isoStr) {
  if (!isoStr) return 'Not specified'
  const d = new Date(isoStr)
  if (Number.isNaN(d.getTime())) return isoStr
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function formatDateTime(isoStr) {
  if (!isoStr) return '—'
  const d = new Date(isoStr)
  if (Number.isNaN(d.getTime())) return isoStr
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function extractErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  // Backend structured detail message (e.g., 400, 401, 403, 404, 409, 503)
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string' && detail.trim()) return detail
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((d) => d.msg || JSON.stringify(d)).join(', ')
  }

  // No HTTP response at all (connection refused, CORS failure, cold-start timeout, offline)
  if (!err?.response) {
    if (err?.code === 'ECONNABORTED') {
      return 'Request timed out waiting for the BriefReady API. If the backend just woke from sleep, please retry in a few seconds.'
    }
    return 'Unable to reach the BriefReady backend API right now. Please check your connection or retry shortly.'
  }

  // Gateway / proxy / database transient errors (e.g., Render cold-start 502/504 or Atlas 503)
  const status = err.response.status
  if (status === 502 || status === 504 || (status === 500 && !detail)) {
    return 'Backend service is temporarily restarting or unavailable. Please retry in a few seconds.'
  }
  if (status === 503) {
    return 'Service temporarily unavailable. Please verify database connectivity and retry.'
  }

  return err?.message || fallback
}
