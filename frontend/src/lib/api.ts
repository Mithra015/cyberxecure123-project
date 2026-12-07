import type {
  Alert,
  AlertStatistics,
  AppInfo,
  AuthResponse,
  DashboardSummary,
  DashboardThreats,
  Incident,
  IncidentStatus,
  InterfaceInfo,
  IpIntel,
  MonitoringStatus,
  Page,
  Packet,
  ReportSummary,
  Role,
  Scan,
  SearchResults,
  SettingItem,
  Severity,
  SourceFilter,
  Threat,
  ThreatStatistics,
  ThreatStatus,
  TrafficAnalysis,
  TrafficResponse,
  User,
} from '../types/api'

const TOKEN_KEY = 'cyberguard.token'
const USER_KEY = 'cyberguard.user'

// The backend is hosted separately from the Vercel frontend. Production builds
// fall back to that deployment when VITE_API_BASE_URL is not configured, so the
// app can never send /api requests to the Vercel domain (which answers them
// with its own 404 page). Development keeps using the Vite proxy, and an
// explicit VITE_API_BASE_URL still wins in every environment.
//
// Vite bakes these values in at build time. A configured value wins, unless it
// points at a *.vercel.app host: the API is never served from Vercel, and such
// a value only reproduces the 404 this app used to show.
const DEFAULT_PRODUCTION_API = 'https://cyberxecure-api-mithra015.onrender.com'

function rejectVercelHost(value: string): string {
  return /\.vercel\.app(\/|$)/i.test(value) ? '' : value
}

const configuredApi = rejectVercelHost((import.meta.env.VITE_API_BASE_URL ?? '').trim())
const API_BASE_URL = (
  configuredApi || (import.meta.env.PROD ? DEFAULT_PRODUCTION_API : '')
).replace(/\/+$/, '')
const configuredWs = rejectVercelHost(
  (import.meta.env.VITE_WS_URL ?? '').trim(),
).replace(/\/+$/, '')
const WS_BASE_URL = configuredWs || API_BASE_URL.replace(/^http/, 'ws')

export class ApiError extends Error {
  status: number
  detail: unknown

  constructor(status: number, message: string, detail?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function storeSession(token: string, user: User): void {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

export function getStoredUser(): User | null {
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as User
  } catch {
    return null
  }
}

type QueryValue = string | number | boolean | null | undefined

export function buildQuery(params: object): string {
  const search = new URLSearchParams()
  for (const [key, raw] of Object.entries(params)) {
    const value = raw as QueryValue | QueryValue[]
    if (value === null || value === undefined || value === '') continue
    if (Array.isArray(value)) {
      value.forEach((item) => {
        if (item !== null && item !== undefined && item !== '') search.append(key, String(item))
      })
    } else {
      search.set(key, String(value))
    }
  }
  const query = search.toString()
  return query ? `?${query}` : ''
}

function detailMessage(detail: unknown): string {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const parts = detail
      .map((item) => {
        if (typeof item === 'string') return item
        if (item && typeof item === 'object' && 'msg' in item) {
          return String((item as { msg: unknown }).msg)
        }
        return null
      })
      .filter(Boolean)
    if (parts.length) return parts.join(' ')
  }
  if (detail && typeof detail === 'object' && 'message' in detail) {
    return String((detail as { message: unknown }).message)
  }
  return ''
}

// The app may run on a host that proxies /api to the backend (see vercel.json)
// or point straight at the backend origin. Try the site's own origin first,
// then the configured backend, so a host without the proxy still works and a
// CORS-restricted backend is never the only option.
function apiOrigins(): string[] {
  return API_BASE_URL ? ['', API_BASE_URL] : ['']
}

async function readPayload(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined
  const contentType = response.headers.get('content-type') || ''
  return contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : await response.text()
}

function isHtmlDocument(payload: unknown): boolean {
  return typeof payload === 'string' && /^\s*</.test(payload)
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken()
  const headers = new Headers(init.headers)
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) headers.set('Authorization', `Bearer ${token}`)

  let response: Response | null = null
  let payload: unknown = null

  for (const origin of apiOrigins()) {
    try {
      const candidate = await fetch(`${origin}${path}`, { ...init, headers })
      const body = await readPayload(candidate)
      // A static host without an /api proxy answers API routes with its SPA
      // HTML. That is a routing miss, not a response, so try the next origin.
      if (candidate.ok && isHtmlDocument(body)) {
        response = null
        payload = null
        continue
      }
      response = candidate
      payload = body
      break
    } catch {
      // Network/CORS failure. Cross-origin JSON requests preflight first, so a
      // failed attempt never reaches the endpoint twice. Try the next origin.
      response = null
      payload = null
    }
  }

  if (!response) {
    throw new ApiError(0, 'Cannot reach the CyberXecure API. Confirm the backend is running.')
  }

  if (response.status === 204) return undefined as T

  if (!response.ok) {
    if (response.status === 401 && getStoredToken()) {
      clearSession()
      window.dispatchEvent(new Event('cyberguard:session-expired'))
    }
    // Never paste a static host's HTML error page into the UI; point at the
    // likely misconfiguration instead.
    const isHtml = isHtmlDocument(payload)
    const detail =
      !isHtml && payload && typeof payload === 'object' && 'detail' in payload
        ? (payload as { detail: unknown }).detail
        : isHtml
          ? undefined
          : payload
    const message =
      detailMessage(detail) ||
      (isHtml
        ? `The server returned an HTML page instead of an API response (HTTP ${response.status}). Check that the deployment proxies /api to the backend.`
        : response.status === 403
          ? 'You do not have permission to perform this action.'
          : `Request failed with status ${response.status}.`)
    throw new ApiError(response.status, message, detail)
  }

  return payload as T
}

export interface ThreatQuery {
  source?: SourceFilter
  severity?: Severity | ''
  status?: ThreatStatus | ''
  category?: string
  search?: string
  start?: string
  end?: string
  limit?: number
  offset?: number
}

export interface AlertQuery {
  source?: SourceFilter
  severity?: Severity | ''
  status?: string
  category?: string
  search?: string
  start?: string
  end?: string
  limit?: number
  offset?: number
}

export interface IncidentQuery {
  source?: SourceFilter | 'manual'
  status?: IncidentStatus | ''
  severity?: Severity | ''
  search?: string
  limit?: number
  offset?: number
}

export const api = {
  login: (username: string, password: string) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  register: (body: { username: string; email: string; full_name: string; password: string }) =>
    request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  me: () => request<User>('/api/auth/me'),

  updateProfile: (body: { full_name: string; email: string }) =>
    request<User>('/api/auth/me', { method: 'PATCH', body: JSON.stringify(body) }),

  changePassword: (body: { current_password: string; new_password: string }) =>
    request<{ message: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  dashboardSummary: (source: SourceFilter) =>
    request<DashboardSummary>(`/api/dashboard/summary${buildQuery({ source })}`),

  dashboardTraffic: (source: SourceFilter, minutes: number) =>
    request<TrafficResponse>(`/api/dashboard/traffic${buildQuery({ source, minutes })}`),

  dashboardThreats: (source: SourceFilter, minutes = 1440) =>
    request<DashboardThreats>(`/api/dashboard/threats${buildQuery({ source, minutes })}`),

  monitoringStatus: () => request<MonitoringStatus>('/api/monitoring/status'),

  interfaces: () => request<InterfaceInfo[]>('/api/monitoring/interfaces'),

  startMonitoring: (body: {
    mode: 'live' | 'simulation'
    interface?: string | null
    scenario?: string
    intensity?: string
    confirmed_authorized?: boolean
  }) =>
    request<MonitoringStatus>('/api/monitoring/start', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  stopMonitoring: () => request<MonitoringStatus>('/api/monitoring/stop', { method: 'POST' }),

  packets: (params: {
    source?: SourceFilter
    protocol?: string
    search?: string
    limit?: number
    offset?: number
  }) => request<Page<Packet>>(`/api/monitoring/packets${buildQuery(params)}`),

  simulate: (scenario: string) =>
    request<{ scenario: string; simulated: boolean; new_indicators: number; notice: string }>(
      '/api/monitoring/simulate',
      {
        method: 'POST',
        body: JSON.stringify({ scenario, confirmed_simulation: true }),
      },
    ),

  alerts: (query: AlertQuery = {}) => request<Page<Alert>>(`/api/alerts${buildQuery(query)}`),

  alert: (id: number) => request<Alert>(`/api/alerts/${id}`),

  alertStats: (source: SourceFilter) =>
    request<AlertStatistics>(`/api/alerts/statistics${buildQuery({ source })}`),

  updateAlert: (id: number, status: string) =>
    request<Alert>(`/api/alerts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  addAlertNote: (id: number, note: string) =>
    request(`/api/alerts/${id}/notes`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),

  threats: (query: ThreatQuery = {}) => request<Page<Threat>>(`/api/threats${buildQuery(query)}`),

  threat: (id: string) => request<Threat>(`/api/threats/${id}`),

  threatStats: (source: SourceFilter, days: number) =>
    request<ThreatStatistics>(`/api/threats/statistics${buildQuery({ source, days })}`),

  updateThreat: (id: string, status: ThreatStatus) =>
    request<Threat>(`/api/threats/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  analyzeThreat: (id: string) =>
    request<{ mode: string; analysis: string; provider: string | null; disclaimer: string }>(
      `/api/ai/analyze/${id}`,
      { method: 'POST' },
    ),

  incidents: (query: IncidentQuery = {}) =>
    request<Page<Incident>>(`/api/incidents${buildQuery(query)}`),

  incident: (id: number) => request<Incident>(`/api/incidents/${id}`),

  createIncident: (body: {
    title: string
    description: string
    severity: Severity
    source_ip?: string | null
    alert_id?: number | null
    assigned_to?: number | null
  }) =>
    request<Incident>('/api/incidents', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateIncident: (
    id: number,
    body: {
      status?: IncidentStatus
      severity?: Severity
      description?: string
      assigned_to?: number | null
      note?: string
      action?: string
    },
  ) =>
    request<Incident>(`/api/incidents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  trafficAnalysis: (params: {
    source: SourceFilter
    minutes?: number
    start?: string
    end?: string
  }) => request<TrafficAnalysis>(`/api/traffic/analysis${buildQuery(params)}`),

  ipIntel: (address: string) =>
    request<IpIntel>(`/api/ip/${encodeURIComponent(address.trim())}`),

  scans: (limit = 20, offset = 0) =>
    request<Page<Scan>>(`/api/scanner/results${buildQuery({ limit, offset })}`),

  scan: (id: string) => request<Scan>(`/api/scanner/results/${id}`),

  startScan: (body: {
    target: string
    scan_type: 'quick' | 'services' | 'custom'
    authorized_confirmed: boolean
    ports?: number[]
  }) =>
    request<Scan>('/api/scanner/start', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  settings: () => request<{ items: SettingItem[] }>('/api/settings'),

  updateSettings: (values: Record<string, string>) =>
    request<{ items: SettingItem[] }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ values }),
    }),

  appInfo: () => request<AppInfo>('/api/settings/application'),

  users: () => request<User[]>('/api/users'),

  createUser: (body: {
    username: string
    email: string
    full_name: string
    password: string
    role: Role
  }) =>
    request<User>('/api/users', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateUserRole: (id: number, role: Role) =>
    request<User>(`/api/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),

  updateUserActive: (id: number, isActive: boolean) =>
    request<User>(`/api/users/${id}/active`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active: isActive }),
    }),

  reportSummary: (minutes: number, source: SourceFilter) =>
    request<ReportSummary>(`/api/reports/summary${buildQuery({ minutes, source })}`),

  search: (query: string) => request<SearchResults>(`/api/search${buildQuery({ q: query })}`),

  health: () =>
    request<{ status: string; database: string; version: string; monitoring: MonitoringStatus }>(
      '/api/health',
    ),
}

export async function downloadReport(
  format: 'csv' | 'pdf',
  minutes: number,
  source: SourceFilter,
): Promise<void> {
  const token = getStoredToken()
  const response = await fetch(
    `${API_BASE_URL}/api/reports/export${buildQuery({ format, minutes, source })}`,
    {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    },
  )
  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    throw new ApiError(
      response.status,
      detailMessage(payload?.detail) || 'The report could not be generated.',
    )
  }
  const blob = await response.blob()
  const disposition = response.headers.get('content-disposition') || ''
  const match = /filename="?([^";]+)"?/i.exec(disposition)
  const filename =
    match?.[1] ||
    `cyberxecure_report_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '_')}.${format}`
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export const websocketUrl = (): string => {
  if (WS_BASE_URL) return `${WS_BASE_URL}/ws/monitoring`
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/ws/monitoring`
}
