import { jsPDF } from 'jspdf'
import { formatCurrency, formatDate, formatDateTime } from './formatters'

const NOTO_REGULAR_URL =
  'https://cdn.jsdelivr.net/gh/notofonts/noto-fonts@main/hinted/ttf/NotoSans/NotoSans-Regular.ttf'
const NOTO_BOLD_URL =
  'https://cdn.jsdelivr.net/gh/notofonts/noto-fonts@main/hinted/ttf/NotoSans/NotoSans-Bold.ttf'

let cachedFontBase64 = { regular: null, bold: null, attempted: false }

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

async function fetchFontBase64(url, timeoutMs = 2000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const resp = await fetch(url, { signal: controller.signal })
    if (!resp.ok) return null
    const buf = await resp.arrayBuffer()
    return arrayBufferToBase64(buf)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Attempt to register NotoSans TrueType Unicode font into jsPDF so symbols like ₹ and →
 * render natively and copy cleanly. Falls back gracefully to vector ₹ + Helvetica offline.
 */
async function ensureUnicodeFont(doc) {
  if (!cachedFontBase64.attempted && typeof fetch === 'function') {
    cachedFontBase64.attempted = true
    const [reg, bold] = await Promise.all([
      fetchFontBase64(NOTO_REGULAR_URL),
      fetchFontBase64(NOTO_BOLD_URL),
    ])
    cachedFontBase64.regular = reg
    cachedFontBase64.bold = bold || reg
  }

  if (cachedFontBase64.regular) {
    try {
      doc.addFileToVFS('NotoSans-Regular.ttf', cachedFontBase64.regular)
      doc.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal')
      if (cachedFontBase64.bold) {
        doc.addFileToVFS('NotoSans-Bold.ttf', cachedFontBase64.bold)
        doc.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold')
      }
      return 'NotoSans'
    } catch {
      return 'helvetica'
    }
  }
  return 'helvetica'
}

/**
 * Draw a crisp scalable PDF vector ₹ glyph at baseline (x, y) when Helvetica fallback is active.
 */
function drawVectorRupee(doc, x, y, fontSize) {
  const h = fontSize * 0.68
  const w = fontSize * 0.48
  const topY = y - h
  const midY = y - h * 0.62
  const bowlBottomY = y - h * 0.34
  const prevLw = doc.getLineWidth()
  const color = doc.getTextColor()
  doc.setDrawColor(color)
  doc.setLineWidth(Math.max(0.65, fontSize * 0.085))

  // Top & middle horizontal bars
  doc.line(x, topY, x + w, topY)
  doc.line(x, midY, x + w, midY)
  // Upper-right rounded shoulder
  doc.line(x + w * 0.45, topY, x + w * 0.72, (topY + midY) / 2)
  doc.line(x + w * 0.72, (topY + midY) / 2, x + w * 0.72, bowlBottomY)
  doc.line(x + w * 0.72, bowlBottomY, x + w * 0.08, bowlBottomY)
  // Diagonal leg
  doc.line(x + w * 0.14, bowlBottomY, x + w * 0.82, y)

  doc.setLineWidth(prevLw)
  return w + fontSize * 0.12
}

function sanitizeForHelvetica(str) {
  return String(str ?? '')
    .replace(/→/g, '->')
    .replace(/—/g, '--')
    .replace(/–/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/•/g, '-')
}

function renderTextLine(doc, text, x, y, fontFamily) {
  if (fontFamily === 'NotoSans') {
    doc.text(String(text ?? ''), x, y)
    return
  }
  const clean = sanitizeForHelvetica(text)
  if (!clean.includes('₹')) {
    doc.text(clean, x, y)
    return
  }
  const fontSize = doc.getFontSize()
  const parts = clean.split('₹')
  let curX = x
  parts.forEach((part, idx) => {
    if (part) {
      doc.text(part, curX, y)
      curX += doc.getTextWidth(part)
    }
    if (idx < parts.length - 1) {
      curX += drawVectorRupee(doc, curX + 0.5, y, fontSize)
    }
  })
}

function renderWrappedLines(doc, text, x, startY, maxWidth, lineHeight, fontFamily, ensureSpace) {
  const source = fontFamily === 'NotoSans' ? String(text ?? '') : sanitizeForHelvetica(text)
  const wrapped = doc.splitTextToSize(source, maxWidth)
  ensureSpace(wrapped.length * lineHeight + 6)
  let y = startY
  wrapped.forEach((line) => {
    renderTextLine(doc, line, x, y, fontFamily)
    y += lineHeight
  })
  return y
}

/**
 * Export a structured, multi-section Project Brief PDF using jsPDF (with Unicode ₹ support).
 */
export async function exportProjectBriefPDF({ project, briefDoc, deliverables = [] }) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const fontFamily = await ensureUnicodeFont(doc)
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 44
  const contentWidth = pageWidth - margin * 2
  let y = 52

  const ensureSpace = (needed = 40) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage()
      y = 48
    }
  }

  // Header Banner
  doc.setFillColor(11, 25, 46)
  doc.rect(0, 0, pageWidth, 88, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont(fontFamily, 'bold')
  doc.setFontSize(18)
  renderTextLine(doc, 'BriefReady — Official Project Brief', margin, 36, fontFamily)
  doc.setFont(fontFamily, 'normal')
  doc.setFontSize(10)
  doc.setTextColor(148, 163, 184)
  renderTextLine(doc, 'From Project Clarity to Continuous Scope Management', margin, 54, fontFamily)
  renderTextLine(
    doc,
    `${project?.current_version > 0 ? `Version ${project.current_version}` : 'Draft (Not Agreed)'}  |  Status: ${(project?.status || 'active').toUpperCase()}`,
    margin,
    70,
    fontFamily
  )

  y = 112

  // Project Overview Box
  doc.setTextColor(15, 23, 42)
  doc.setFont(fontFamily, 'bold')
  doc.setFontSize(14)
  renderTextLine(doc, project?.name || 'Project Brief', margin, y, fontFamily)
  y += 20

  doc.setFont(fontFamily, 'normal')
  doc.setFontSize(10)
  doc.setTextColor(51, 65, 85)
  const metaLines = [
    `Client: ${project?.client_name || 'N/A'} (${project?.client_email || 'N/A'})`,
    `Freelancer: ${project?.freelancer_name || 'N/A'}`,
    `Official Budget: ${formatCurrency(project?.budget, project?.currency)}  |  Deadline: ${formatDate(project?.deadline)} (${project?.duration_days || 0} days)`,
    `AI Analysis Engine: ${briefDoc?.ai_mode === 'live_llm' ? `Live LLM (${briefDoc?.ai_model})` : `BriefReady NLP Engine (${briefDoc?.ai_model || 'rule-based'})`}`,
  ]
  metaLines.forEach((line) => {
    renderTextLine(doc, line, margin, y, fontFamily)
    y += 15
  })
  y += 8

  const addSection = (title, items, emptyMsg = 'None specified.') => {
    ensureSpace(50)
    doc.setFillColor(239, 246, 255)
    doc.rect(margin, y, contentWidth, 22, 'F')
    doc.setFont(fontFamily, 'bold')
    doc.setFontSize(11)
    doc.setTextColor(29, 78, 216)
    renderTextLine(doc, title, margin + 8, y + 15, fontFamily)
    y += 32

    doc.setFont(fontFamily, 'normal')
    doc.setFontSize(9.5)
    doc.setTextColor(30, 41, 59)

    if (!items || items.length === 0) {
      renderTextLine(doc, emptyMsg, margin + 6, y, fontFamily)
      y += 18
      return
    }

    items.forEach((item) => {
      y = renderWrappedLines(doc, `• ${item}`, margin + 6, y, contentWidth - 12, 13, fontFamily, ensureSpace)
      y += 4
    })
    y += 8
  }

  const brief = briefDoc?.current_brief || {}
  const meta = brief.extracted_metadata || {}

  addSection('Extracted Request Metadata', [
    `Target Platform: ${meta.target_platform || 'Not specified'}`,
    `Mentioned Budget in Request: ${meta.mentioned_budget || 'Not specified'}`,
    `Mentioned Timeline in Request: ${meta.mentioned_timeline || 'Not specified'}`,
    `Goal Summary: ${meta.client_goal_summary || 'Not specified'}`,
  ])

  addSection('1. Confirmed Requirements', brief.confirmed_requirements)
  addSection('2. Unclear Requirements (Needs Clarification)', brief.unclear_requirements)
  addSection('3. Missing Information', brief.missing_information)
  addSection('4. Original Client Quotes (Verbatim)', brief.original_client_quotes)

  const delivLines = deliverables.length
    ? deliverables.map(
        (d) => `[${d.is_completed ? 'DONE' : 'TODO'}] ${d.title}${d.description ? ` — ${d.description}` : ''} (${d.category})`
      )
    : (brief.deliverables_checklist || []).map((d) => `[TODO] ${d.title}${d.description ? ` — ${d.description}` : ''}`)

  addSection('5. Deliverables Checklist', delivLines)
  addSection('6. Questions for Client', brief.questions_for_client)
  addSection('7. Suggested Assumptions (Unconfirmed)', brief.suggested_assumptions)

  if (briefDoc?.raw_client_request) {
    addSection('Original Raw Client Request', [briefDoc.raw_client_request])
  }

  const safeName = (project?.name || 'BriefReady_Project').replace(/[^a-z0-9-_]+/gi, '_')
  doc.save(`${safeName}_Brief.pdf`)
}

/**
 * Export a structured AI Complexity, Effort & Budget Feasibility Report PDF using jsPDF.
 */
export async function exportEstimationReportPDF({ project, estimate }) {
  if (!estimate) return
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const fontFamily = await ensureUnicodeFont(doc)
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 44
  const contentWidth = pageWidth - margin * 2
  let y = 52

  const cur = estimate.currency || project?.currency || '₹'
  const fmtMoney = (val) => formatCurrency(val, cur)

  const ensureSpace = (needed = 40) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage()
      y = 48
    }
  }

  doc.setFillColor(11, 25, 46)
  doc.rect(0, 0, pageWidth, 88, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont(fontFamily, 'bold')
  doc.setFontSize(17)
  renderTextLine(doc, 'BriefReady — Effort & Budget Feasibility Report', margin, 36, fontFamily)
  doc.setFont(fontFamily, 'normal')
  doc.setFontSize(10)
  doc.setTextColor(148, 163, 184)
  renderTextLine(doc, `Project: ${estimate.project_name || project?.name || 'Project'}  |  Type: ${estimate.project_type}`, margin, 54, fontFamily)
  renderTextLine(
    doc,
    `Complexity: ${estimate.overall_complexity}  |  Variance: ${estimate.budget_variance?.status}  |  Timeline: ${estimate.timeline_feasibility?.status}`,
    margin,
    70,
    fontFamily
  )

  y = 110

  const addSection = (title, lines) => {
    ensureSpace(50)
    doc.setFillColor(239, 246, 255)
    doc.rect(margin, y, contentWidth, 22, 'F')
    doc.setFont(fontFamily, 'bold')
    doc.setFontSize(11)
    doc.setTextColor(29, 78, 216)
    renderTextLine(doc, title, margin + 8, y + 15, fontFamily)
    y += 32

    doc.setFont(fontFamily, 'normal')
    doc.setFontSize(9.5)
    doc.setTextColor(30, 41, 59)

    if (!lines || lines.length === 0) {
      renderTextLine(doc, 'None.', margin + 6, y, fontFamily)
      y += 18
      return
    }
    lines.forEach((line) => {
      y = renderWrappedLines(doc, `• ${line}`, margin + 6, y, contentWidth - 12, 13, fontFamily, ensureSpace)
      y += 4
    })
    y += 6
  }

  addSection('1. Estimation Summary & Disclaimer', [
    `Disclaimer: ${estimate.disclaimer}`,
    `Total Engineering Hours: ${estimate.total_engineering_hours} hrs`,
    `Module Cost Subtotal: ${fmtMoney(estimate.module_cost_subtotal)}`,
    `Contingency (${estimate.contingency_percent}%): ${fmtMoney(estimate.contingency_amount)} — ${estimate.contingency_reason}`,
    `Estimated Cost Range: ${fmtMoney(estimate.estimated_cost_min)} to ${fmtMoney(estimate.estimated_cost_max)} (Midpoint: ${fmtMoney(estimate.estimated_cost_midpoint)})`,
    `Estimated Duration: ${estimate.timeline_feasibility?.estimated_working_days} working days / ${estimate.timeline_feasibility?.estimated_calendar_days} calendar days`,
  ])

  addSection(
    '2. Module-wise Effort & Cost Breakdown',
    (estimate.modules || []).map(
      (m) =>
        `${m.module_name} [${m.complexity}] — ${m.estimated_hours} hrs x ${fmtMoney(m.hourly_rate)}/hr (${m.rate_role}) = ${fmtMoney(m.estimated_cost)} | ${m.reason}`
    )
  )

  addSection(
    '3. Why This Budget?',
    (estimate.why_this_budget || []).map(
      (f) =>
        `[${f.source_type === 'ai_insight' ? 'AI Insight' : 'Calculated'}] ${f.factor_name} (${f.affected_module}): ${f.reason}` +
        (f.additional_cost > 0 ? ` (+${f.additional_hours} hrs, ${fmtMoney(f.additional_cost)})` : '')
    )
  )

  addSection('4. Client Budget Variance Analysis', [
    `Client Submitted Budget: ${fmtMoney(estimate.budget_variance?.client_budget)}`,
    `Estimated Range: ${fmtMoney(estimate.budget_variance?.estimated_min_cost)} – ${fmtMoney(estimate.budget_variance?.estimated_max_cost)}`,
    `Difference vs Midpoint: ${fmtMoney(estimate.budget_variance?.budget_difference)} (${estimate.budget_variance?.variance_percent}%)`,
    `Status: ${estimate.budget_variance?.status} — ${estimate.budget_variance?.explanation}`,
  ])

  addSection('5. Timeline Feasibility Analysis', [
    `Requested Deadline: ${formatDate(estimate.timeline_feasibility?.requested_deadline)} (${estimate.timeline_feasibility?.requested_duration_days} days)`,
    `Estimated Completion: ${estimate.timeline_feasibility?.estimated_calendar_days} calendar days (Target: ${formatDate(estimate.timeline_feasibility?.estimated_completion_date)})`,
    `Capacity Assumptions: ${estimate.timeline_feasibility?.hours_per_day} hrs/day x ${estimate.timeline_feasibility?.parallel_team_factor} parallel factor`,
    `Status: ${estimate.timeline_feasibility?.status}`,
    ...(estimate.timeline_feasibility?.scheduling_risks || []).map((r) => `Risk: ${r}`),
    ...(estimate.timeline_feasibility?.recommendations || []).map((r) => `Timeline Advice: ${r}`),
  ])

  addSection(
    '6. Missing Requirements & Potential Impact',
    (estimate.missing_requirements || []).map(
      (mr) =>
        `[${mr.severity}] ${mr.title} — Potential Impact: +${mr.potential_additional_hours} hrs (${fmtMoney(mr.potential_additional_cost)}). ${mr.impact_explanation}`
    )
  )

  addSection('7. AI & Delivery Recommendations', estimate.ai_recommendations || [])

  const safeName = (project?.name || estimate.project_name || 'BriefReady_Project').replace(/[^a-z0-9-_]+/gi, '_')
  doc.save(`${safeName}_Estimate_Report.pdf`)
}

/**
 * Export a complete Scope Change-Order & Version History Contract PDF including
 * Original vs Updated Scope, Diffs, Budget/Deadline changes, and Approvals.
 */
export async function exportScopeChangeOrderPDF({ project, comparison, versions = [] }) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const fontFamily = await ensureUnicodeFont(doc)
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 44
  const contentWidth = pageWidth - margin * 2
  let y = 52

  const cur = comparison?.currency || project?.currency || '₹'
  const fmtMoney = (val) => formatCurrency(val, cur)

  const ensureSpace = (needed = 40) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage()
      y = 48
    }
  }

  // Banner
  doc.setFillColor(11, 25, 46)
  doc.rect(0, 0, pageWidth, 88, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont(fontFamily, 'bold')
  doc.setFontSize(17)
  renderTextLine(doc, 'BriefReady — Scope Change-Order & Version History', margin, 36, fontFamily)
  doc.setFont(fontFamily, 'normal')
  doc.setFontSize(10)
  doc.setTextColor(148, 163, 184)
  renderTextLine(
    doc,
    `Project: ${comparison?.project_name || project?.name || 'Project'}  |  Official Version: ${project?.current_version > 0 ? `Version ${project.current_version}` : 'Draft'}`,
    margin,
    54,
    fontFamily
  )
  renderTextLine(
    doc,
    `Client: ${project?.client_name || 'N/A'}  |  Freelancer: ${project?.freelancer_name || 'N/A'}`,
    margin,
    70,
    fontFamily
  )

  y = 110

  const addSection = (title, lines, emptyMsg = 'None recorded.') => {
    ensureSpace(50)
    doc.setFillColor(239, 246, 255)
    doc.rect(margin, y, contentWidth, 22, 'F')
    doc.setFont(fontFamily, 'bold')
    doc.setFontSize(11)
    doc.setTextColor(29, 78, 216)
    renderTextLine(doc, title, margin + 8, y + 15, fontFamily)
    y += 32

    doc.setFont(fontFamily, 'normal')
    doc.setFontSize(9.5)
    doc.setTextColor(30, 41, 59)

    if (!lines || lines.length === 0) {
      renderTextLine(doc, emptyMsg, margin + 6, y, fontFamily)
      y += 18
      return
    }
    lines.forEach((line) => {
      y = renderWrappedLines(doc, `• ${line}`, margin + 6, y, contentWidth - 12, 13, fontFamily, ensureSpace)
      y += 4
    })
    y += 6
  }

  const orig = comparison?.original || {}
  const curr = comparison?.current || {}
  const diff = comparison?.diff || {}

  addSection('1. Executive Budget & Timeline Summary', [
    `Original Approved Budget (Version 1): ${fmtMoney(orig.budget ?? project?.original_budget)}`,
    `Updated Official Budget: ${fmtMoney(curr.budget ?? project?.budget)} (Total Change: ${(diff.budget_delta || 0) >= 0 ? '+' : ''}${fmtMoney(diff.budget_delta || 0)})`,
    `Original Deadline & Duration: ${formatDate(orig.deadline ?? project?.original_deadline)} (${orig.duration_days ?? project?.original_duration_days ?? 0} days)`,
    `Updated Official Deadline & Duration: ${formatDate(curr.deadline ?? project?.deadline)} (${curr.duration_days ?? project?.duration_days ?? 0} days; +${diff.duration_days_delta || 0} days)`,
    `Total Scope Versions Recorded: ${versions.length}`,
  ])

  addSection('2. Original Project Scope (Version 1 Baseline)', [
    ...(orig.confirmed_requirements || []).map((r) => `Requirement: ${r}`),
    ...(orig.deliverables || []).map((d) => `Initial Deliverable: ${d}`),
  ])

  addSection('3. Updated Official Project Scope', [
    ...(curr.confirmed_requirements || []).map((r) => `Confirmed Requirement: ${r}`),
    ...(curr.deliverables || []).map((d) => `Official Deliverable: ${d}`),
  ])

  addSection('4. Original vs Updated Scope Differences', [
    ...(diff.added_requirements || []).map((r) => `[ADDED REQUIREMENT] ${r}`),
    ...(diff.removed_or_modified_requirements || []).map((r) => `[MODIFIED/REMOVED] ${r}`),
    ...(diff.new_deliverables || []).map(
      (d) => `[ADDED DELIVERABLE - Version ${d.version_added || 2}] ${d.title}${d.description ? ` — ${d.description}` : ''}`
    ),
  ])

  addSection('5. Approved Change Orders & Rejected Proposals', [
    ...(diff.newly_added_features || []).map(
      (f) =>
        `[APPROVED] ${f.title} (+${fmtMoney(f.estimated_cost)}, +${f.estimated_days}d) | Proposed by ${f.proposed_by_name} | Approved by ${f.decided_by_name} on ${formatDateTime(f.decided_at)}${f.client_comments ? ` | Comment: "${f.client_comments}"` : ''}`
    ),
    ...(diff.rejected_proposals || []).map(
      (f) =>
        `[REJECTED - Excluded] ${f.title} (${fmtMoney(f.estimated_cost)}, ${f.estimated_days}d) | Rejected by ${f.decided_by_name} on ${formatDateTime(f.decided_at)}${f.client_comments ? ` | Reason: "${f.client_comments}"` : ''}`
    ),
  ])

  addSection(
    '6. Complete Chronological Version History',
    versions.map(
      (v) =>
        `${v.version_label} — ${v.feature_name} (${formatDateTime(v.decision_date)}) | Proposed by: ${v.freelancer_name} | Signed off by: ${v.client_name} | Budget: ${fmtMoney(v.budget_before)} → ${fmtMoney(v.budget_after)} | Deadline: ${formatDate(v.deadline_before)} → ${formatDate(v.deadline_after)} (${v.duration_days_after}d)${v.comments ? ` | Notes: ${v.comments}` : ''}`
    )
  )

  const safeName = (comparison?.project_name || project?.name || 'BriefReady_Project').replace(/[^a-z0-9-_]+/gi, '_')
  doc.save(`${safeName}_Scope_Change_Order.pdf`)
}
