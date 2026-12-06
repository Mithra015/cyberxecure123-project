import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { getStoredToken, websocketUrl } from '../lib/api'
import { useAuth } from './AuthContext'
import type {
  Alert,
  MonitoringStatus,
  Packet,
  RealtimeMessage,
  Threat,
  TrafficStats,
} from '../types/api'

interface RealtimeContextValue {
  connected: boolean
  connecting: boolean
  stats: TrafficStats | null
  monitoring: MonitoringStatus | null
  packets: Packet[]
  latestThreat: Threat | null
  latestAlert: Alert | null
  signal: number
  clearPackets: () => void
  sendStatusRequest: () => void
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null)

function safeParse(data: unknown): RealtimeMessage | null {
  if (typeof data !== 'string') return null
  try {
    const parsed = JSON.parse(data) as RealtimeMessage
    return parsed && typeof parsed.type === 'string' ? parsed : null
  } catch {
    return null
  }
}

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [connected, setConnected] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [stats, setStats] = useState<TrafficStats | null>(null)
  const [monitoring, setMonitoring] = useState<MonitoringStatus | null>(null)
  const [packets, setPackets] = useState<Packet[]>([])
  const [latestThreat, setLatestThreat] = useState<Threat | null>(null)
  const [latestAlert, setLatestAlert] = useState<Alert | null>(null)
  const [signal, setSignal] = useState(0)
  const socketRef = useRef<WebSocket | null>(null)
  const reconnectRef = useRef<number | null>(null)
  const pingRef = useRef<number | null>(null)

  const clearPackets = useCallback(() => setPackets([]), [])

  const sendStatusRequest = useCallback(() => {
    const socket = socketRef.current
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'status' }))
    }
  }, [])

  useEffect(() => {
    if (!user) {
      setConnected(false)
      setConnecting(false)
      return
    }
    let stopped = false
    let attempt = 0
    let socket: WebSocket | null = null

    const connect = () => {
      if (stopped) return
      setConnecting(true)
      socket = new WebSocket(websocketUrl())
      socketRef.current = socket

      socket.onopen = () => {
        if (stopped || !socket) return
        setConnected(true)
        setConnecting(false)
        attempt = 0
        const token = getStoredToken()
        if (token) socket.send(JSON.stringify({ type: 'auth', token }))
        if (pingRef.current) window.clearInterval(pingRef.current)
        pingRef.current = window.setInterval(() => {
          if (socket?.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'ping' }))
          }
        }, 30000)
      }

      socket.onmessage = (event) => {
        const message = safeParse(event.data)
        if (!message) return
        switch (message.type) {
          case 'connected':
            if (message.data?.monitoring) setMonitoring(message.data.monitoring)
            setSignal((value) => value + 1)
            break
          case 'packet':
            setPackets((current) => [message.data as Packet, ...current].slice(0, 120))
            setSignal((value) => value + 1)
            break
          case 'threat':
            setLatestThreat(message.data as Threat)
            setSignal((value) => value + 1)
            break
          case 'alert':
            setLatestAlert(message.data as Alert)
            setSignal((value) => value + 1)
            break
          case 'traffic_stats':
            setStats(message.data as TrafficStats)
            if (message.data?.monitoring) setMonitoring(message.data.monitoring)
            setSignal((value) => value + 1)
            break
          case 'monitoring_status':
            setMonitoring(message.data as MonitoringStatus)
            setSignal((value) => value + 1)
            break
          default:
            break
        }
      }

      socket.onclose = () => {
        setConnected(false)
        setConnecting(false)
        if (pingRef.current) {
          window.clearInterval(pingRef.current)
          pingRef.current = null
        }
        if (stopped) return
        attempt = Math.min(attempt + 1, 6)
        const delay = Math.min(1000 * 2 ** attempt, 15000)
        reconnectRef.current = window.setTimeout(connect, delay)
      }

      socket.onerror = () => {
        socket?.close()
      }
    }

    connect()

    return () => {
      stopped = true
      if (reconnectRef.current) window.clearTimeout(reconnectRef.current)
      if (pingRef.current) window.clearInterval(pingRef.current)
      socketRef.current = null
      if (socket && socket.readyState <= WebSocket.OPEN) socket.close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  const value = useMemo<RealtimeContextValue>(
    () => ({
      connected,
      connecting,
      stats,
      monitoring,
      packets,
      latestThreat,
      latestAlert,
      signal,
      clearPackets,
      sendStatusRequest,
    }),
    [
      connected,
      connecting,
      stats,
      monitoring,
      packets,
      latestThreat,
      latestAlert,
      signal,
      clearPackets,
      sendStatusRequest,
    ],
  )

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>
}

export function useRealtime(): RealtimeContextValue {
  const context = useContext(RealtimeContext)
  if (!context) throw new Error('useRealtime must be used inside RealtimeProvider')
  return context
}
