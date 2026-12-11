import { useEffect, useRef } from 'react'
import { useWebSocket } from '../context/WebSocketContext'

/**
 * Subscribe to real-time WebSocket updates for a specific project (or all projects when projectId is null)
 * and re-run callback automatically with REST fallback polling if WebSocket is unavailable.
 */
export function useRealtimeSync(projectId, callback, eventTypes = null, fallbackMs = 30000) {
  const ws = useWebSocket()
  const cbRef = useRef(callback)
  cbRef.current = callback

  useEffect(() => {
    if (!ws) return undefined
    if (projectId) {
      ws.subscribeProject(projectId)
    }
    const unsub = ws.subscribe((evt) => {
      if (projectId && evt.project_id && evt.project_id !== projectId) return
      if (Array.isArray(eventTypes) && eventTypes.length > 0 && !eventTypes.includes(evt.event)) return
      cbRef.current?.(evt)
    })
    return () => {
      unsub()
      if (projectId) {
        ws.unsubscribeProject(projectId)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws, projectId])

  // REST fallback polling ONLY when WebSocket is disconnected/reconnecting
  useEffect(() => {
    if (!ws || ws.wsStatus === 'connected' || ws.wsStatus === 'connecting') return undefined
    const timer = setInterval(() => {
      cbRef.current?.({ type: 'rest_fallback' })
    }, fallbackMs)
    return () => clearInterval(timer)
  }, [ws?.wsStatus, fallbackMs])
}
