import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  CheckCheck,
  Download,
  FolderKanban,
  MessageSquare,
  Paperclip,
  Send,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useRealtimeSync } from '../hooks/useRealtimeSync'
import { messagesAPI } from '../services/api'
import EmptyState from '../components/common/EmptyState'
import { extractErrorMessage, formatDateTime } from '../utils/formatters'

const BLOCKED_EXT = /\.(exe|bat|cmd|sh|ps1|vbs|js|msi|dll|com|scr)$/i

export default function MessagesPage() {
  const { id: routeProjectId } = useParams()
  const { user } = useAuth()
  const isFreelancer = String(user?.role || '').trim().toLowerCase() === 'freelancer'

  const [conversations, setConversations] = useState([])
  const [selectedId, setSelectedId] = useState(routeProjectId || '')
  const [thread, setThread] = useState(null)
  const [loadingInbox, setLoadingInbox] = useState(true)
  const [loadingThread, setLoadingThread] = useState(false)

  const [text, setText] = useState('')
  const [attachments, setAttachments] = useState([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const bottomRef = useRef(null)

  const notifyUnreadRefresh = () => {
    window.dispatchEvent(new CustomEvent('briefready:messages-updated'))
  }

  const loadInbox = useCallback(async () => {
    try {
      const data = await messagesAPI.inbox()
      const list = data.conversations || []
      setConversations(list)
      setSelectedId((prev) => {
        if (routeProjectId) return routeProjectId
        if (prev && list.some((c) => c.project_id === prev)) return prev
        return list[0]?.project_id || ''
      })
      notifyUnreadRefresh()
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load conversations.'))
    } finally {
      setLoadingInbox(false)
    }
  }, [routeProjectId])

  const loadThread = useCallback(async (pid) => {
    if (!pid) {
      setThread(null)
      return
    }
    setLoadingThread(true)
    try {
      const data = await messagesAPI.listByProject(pid, true)
      setThread(data)
      setConversations((prev) =>
        prev.map((c) => (c.project_id === pid ? { ...c, unread_count: 0 } : c))
      )
      notifyUnreadRefresh()
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load messages.'))
    } finally {
      setLoadingThread(false)
    }
  }, [])

  useEffect(() => {
    if (routeProjectId) setSelectedId(routeProjectId)
  }, [routeProjectId])

  useEffect(() => {
    loadInbox()
  }, [loadInbox])

  useEffect(() => {
    if (selectedId) loadThread(selectedId)
  }, [selectedId, loadThread])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [thread?.messages?.length])

  useRealtimeSync(
    selectedId || null,
    ['project_message_received', 'messages_read'],
    () => {
      loadInbox()
      if (selectedId) loadThread(selectedId)
    }
  )

  const handleFileSelect = async (e) => {
    const files = Array.from(e.target.files || [])
    if (!files.length) return
    setError('')

    for (const file of files) {
      if (BLOCKED_EXT.test(file.name)) {
        setError(`Executable or script file "${file.name}" is blocked for security.`)
        e.target.value = ''
        return
      }
      if (file.size > 5_000_000) {
        setError(`File "${file.name}" exceeds the 5 MB attachment limit.`)
        e.target.value = ''
        return
      }
    }

    const encoded = await Promise.all(
      files.slice(0, 3 - attachments.length).map(
        (file) =>
          new Promise((resolve, reject) => {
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
    setAttachments((prev) => [...prev, ...encoded].slice(0, 3))
    e.target.value = ''
  }

  const handleSend = async (e) => {
    e.preventDefault()
    if (!selectedId || sending) return
    const clean = text.trim()
    if (!clean && attachments.length === 0) {
      setError('Enter a message or attach at least one file before sending.')
      return
    }
    setSending(true)
    setError('')
    try {
      await messagesAPI.send(selectedId, {
        content: clean,
        attachments,
      })
      setText('')
      setAttachments([])
      await Promise.all([loadThread(selectedId), loadInbox()])
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to send message.'))
    } finally {
      setSending(false)
    }
  }

  const handleDownload = async (msgId, att) => {
    try {
      const blob = await messagesAPI.downloadAttachment(selectedId, msgId, att.id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = att.filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to download attachment.'))
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          {routeProjectId && (
            <Link
              to={`/projects/${routeProjectId}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Project Overview
            </Link>
          )}
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-electric-50 text-electric-600">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Project Messages</h1>
              <p className="text-sm text-slate-500">
                Real-time two-way chat &amp; file sharing scoped directly to your assigned projects.
              </p>
            </div>
          </div>
        </div>
        {selectedId && (
          <Link to={`/projects/${selectedId}/ideas`} className="btn-secondary text-xs">
            View Project Idea Suggestions →
          </Link>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loadingInbox ? (
        <div className="saas-card flex h-52 flex-col items-center justify-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-electric-600 border-t-transparent" />
          <p className="text-xs font-medium text-slate-500">Loading conversations...</p>
        </div>
      ) : conversations.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No messages yet"
          description="Project chat threads become available as soon as a Client project request is accepted by a Freelancer."
          action={
            <Link to={isFreelancer ? '/freelancer/requests' : '/find-freelancers'} className="btn-primary text-xs">
              {isFreelancer ? 'View Incoming Requests' : 'Create Your First Project'}
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Conversations Sidebar */}
          <aside className="lg:col-span-4 saas-card p-3 space-y-1.5 max-h-[540px] overflow-y-auto">
            <div className="px-2 py-1 text-xs font-bold uppercase tracking-wider text-slate-500">
              Assigned Projects ({conversations.length})
            </div>
            {conversations.map((c) => {
              const active = c.project_id === selectedId
              return (
                <button
                  key={c.project_id}
                  type="button"
                  onClick={() => setSelectedId(c.project_id)}
                  className={`w-full text-left rounded-xl px-3.5 py-3 transition border ${
                    active
                      ? 'border-electric-500 bg-electric-50/70'
                      : 'border-transparent hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900 truncate">{c.project_name}</span>
                    {c.unread_count > 0 && (
                      <span className="rounded-full bg-electric-600 px-2 py-0.5 text-[10px] font-bold text-white shrink-0">
                        {c.unread_count}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-slate-500 capitalize">
                    {c.counterpart_role}: {c.counterpart_name}
                  </div>
                  {c.last_message_preview && (
                    <p className="mt-1 text-xs text-slate-600 truncate">
                      {c.last_message_sender ? `${c.last_message_sender}: ` : ''}
                      {c.last_message_preview}
                    </p>
                  )}
                </button>
              )
            })}
          </aside>

          {/* Active Chat Panel */}
          <section className="lg:col-span-8 saas-card flex flex-col h-[580px] overflow-hidden">
            {/* Chat Header */}
            <div className="border-b border-slate-100 px-5 py-3.5 flex items-center justify-between gap-3 bg-white">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {thread?.project_name || 'Select a project'}
                </h2>
                {thread && (
                  <p className="text-xs text-slate-500 capitalize">
                    Chatting with {thread.counterpart_role}: <strong>{thread.counterpart_name}</strong>
                  </p>
                )}
              </div>
              {selectedId && (
                <Link to={`/projects/${selectedId}`} className="text-xs font-semibold text-electric-600 hover:underline">
                  Project Details →
                </Link>
              )}
            </div>

            {/* Chat Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/50">
              {loadingThread && !thread ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-electric-600 border-t-transparent" />
                  <span>Loading chat history...</span>
                </div>
              ) : !(thread?.messages?.length > 0) ? (
                <div className="flex flex-col items-center justify-center h-full text-center text-xs text-slate-500">
                  <MessageSquare className="h-8 w-8 text-slate-300 mb-2" />
                  <p className="font-semibold text-slate-700">No messages yet</p>
                  <p className="mt-1">Send the first message or share a file to start collaborating.</p>
                </div>
              ) : (
                thread.messages.map((m) => {
                  const isMine = m.sender_id === user?.id
                  return (
                    <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm shadow-sm ${
                          isMine
                            ? 'bg-navy-900 text-white rounded-br-sm'
                            : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-[11px] opacity-80 mb-1">
                          <span className="font-bold">{m.sender_name}</span>
                          <span className="capitalize">({m.sender_role})</span>
                        </div>
                        {m.content && <p className="whitespace-pre-wrap leading-relaxed text-[13px]">{m.content}</p>}

                        {m.attachments?.length > 0 && (
                          <div className="mt-2.5 space-y-1.5">
                            {m.attachments.map((att) => (
                              <button
                                key={att.id}
                                type="button"
                                onClick={() => handleDownload(m.id, att)}
                                className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium w-full text-left transition ${
                                  isMine
                                    ? 'bg-navy-800 hover:bg-navy-950 text-cyanbrand-100'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                }`}
                              >
                                <Download className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate flex-1">{att.filename}</span>
                                <span className="text-[10px] opacity-75 shrink-0">
                                  {Math.max(1, Math.round((att.size_bytes || 0) / 1024))} KB
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400 px-1">
                        <span>{formatDateTime(m.created_at)}</span>
                        {isMine && m.read_by?.length > 1 && (
                          <CheckCheck className="h-3 w-3 text-electric-600" aria-label="Read" />
                        )}
                      </div>
                    </div>
                  )
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Composer */}
            <form noValidate onSubmit={handleSend} className="border-t border-slate-200 bg-white p-3.5 space-y-2.5">
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {attachments.map((att, idx) => (
                    <span
                      key={`${att.filename}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                    >
                      <Paperclip className="h-3 w-3" />
                      <span className="max-w-[160px] truncate">{att.filename}</span>
                      <button
                        type="button"
                        aria-label={`Remove attachment ${att.filename}`}
                        onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-end gap-2">
                <label className="btn-secondary py-2.5 px-3 cursor-pointer shrink-0" title="Attach file (max 5 MB)">
                  <Paperclip className="h-4 w-4 text-slate-600" />
                  <span className="sr-only">Attach file</span>
                  <input
                    type="file"
                    multiple
                    disabled={attachments.length >= 3}
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </label>

                <div className="flex-1">
                  <label htmlFor="chat-message-input" className="sr-only">
                    Message text
                  </label>
                  <textarea
                    id="chat-message-input"
                    rows={1}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        handleSend(e)
                      }
                    }}
                    placeholder="Write a message to your project partner..."
                    className="input-field py-2.5 text-sm resize-none"
                  />
                </div>

                <button type="submit" disabled={sending} className="btn-primary py-2.5 px-4 shrink-0 text-xs">
                  <Send className="h-4 w-4" />
                  {sending ? 'Sending...' : 'Send'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}
