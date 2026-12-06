import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  BookOpen,
  ChevronDown,
  Command,
  LogOut,
  Menu,
  MonitorCog,
  Palette,
  Search,
  Settings,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { NAV_SECTIONS, SEVERITY_META } from '../../lib/constants'
import { api } from '../../lib/api'
import { cn, formatTime, relativeTime } from '../../lib/utils'
import { useApi } from '../../hooks/useApi'
import { useAuth } from '../../contexts/AuthContext'
import { useRealtime } from '../../contexts/RealtimeContext'
import { useTheme } from '../../contexts/ThemeContext'
import { AlertStatusBadge, SeverityBadge, SourceBadge, StatusDot } from '../ui/badges'

function currentPage(pathname: string): { title: string; section: string } {
  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      if (item.end ? pathname === item.path : pathname.startsWith(item.path)) {
        return { title: item.label, section: section.title }
      }
    }
  }
  return { title: 'Security Operations', section: 'CyberXecure' }
}

export function TopBar({
  onOpenPalette,
  onOpenMobileNav,
  alertCount,
}: {
  onOpenPalette: () => void
  onOpenMobileNav: () => void
  alertCount: number
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const { connected, monitoring } = useRealtime()
  const { accent, setAccent } = useTheme()
  const [now, setNow] = useState(() => new Date())
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const notificationsRef = useRef<HTMLDivElement>(null)
  const userMenuRef = useRef<HTMLDivElement>(null)
  const page = currentPage(location.pathname)

  const alerts = useApi('topbar-alerts', () => api.alerts({ limit: 6 }), { pollMs: 45000 })

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (notificationsRef.current && !notificationsRef.current.contains(event.target as Node)) {
        setNotificationsOpen(false)
      }
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  useEffect(() => {
    setNotificationsOpen(false)
    setUserMenuOpen(false)
  }, [location.pathname])

  const cycleAccent = () => {
    const order = ['cyan', 'blue', 'purple'] as const
    const index = order.indexOf(accent)
    setAccent(order[(index + 1) % order.length])
  }

  return (
    <header className="sticky top-0 z-30 border-b border-line/60 bg-base/85 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-2 px-3 sm:gap-3 sm:px-5">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="rounded-lg p-2 text-muted transition hover:bg-elevated hover:text-ink lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="hidden min-w-0 md:block">
          <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-muted/60">
            {page.section}
          </p>
          <h2 className="truncate font-display text-sm font-semibold text-ink">{page.title}</h2>
        </div>

        <button
          type="button"
          onClick={onOpenPalette}
          className="group ml-auto flex h-9 min-w-0 items-center gap-2 rounded-xl border border-line/80 bg-panel/60 px-3 text-xs text-muted transition hover:border-accent/25 hover:bg-elevated sm:ml-4 sm:w-64 md:w-72 lg:w-80"
          aria-label="Open global search"
        >
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden flex-1 text-left sm:block">Search indicators, IPs, incidents…</span>
          <span className="hidden items-center gap-0.5 rounded-md border border-line/80 bg-elevated px-1.5 py-0.5 font-mono text-[9px] text-muted/80 sm:flex">
            <Command className="h-2.5 w-2.5" />K
          </span>
        </button>

        <div className="hidden items-center gap-2 xl:flex">
          {monitoring?.running ? (
            <span
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[10px] font-semibold uppercase tracking-[0.1em]',
                monitoring.mode === 'live'
                  ? 'border-success/25 bg-success/[0.07] text-success'
                  : 'border-purple/25 bg-purple/[0.08] text-purple',
              )}
              title={monitoring.mode === 'live' ? 'Live capture is running' : 'Simulation is running'}
            >
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inset-0 animate-pulse-ring rounded-full bg-current opacity-60" />
                <span className="relative h-1.5 w-1.5 rounded-full bg-current" />
              </span>
              {monitoring.mode === 'live' ? 'Live feed' : 'Sim feed'}
            </span>
          ) : (
            <span className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-line/70 bg-panel/50 px-2 text-[10px] font-medium uppercase tracking-[0.1em] text-muted">
              <StatusDot active={false} /> Idle
            </span>
          )}
          <span className="inline-flex h-7 items-center rounded-lg border border-line/70 bg-panel/50 px-2 font-mono text-[10px] tabular-nums text-muted">
            {now.toISOString().slice(11, 19)} UTC
          </span>
        </div>

        <div className="relative" ref={notificationsRef}>
          <button
            type="button"
            onClick={() => {
              setNotificationsOpen((open) => !open)
              setUserMenuOpen(false)
            }}
            className={cn(
              'relative rounded-xl border border-line/70 bg-panel/50 p-2 text-muted transition hover:border-accent/25 hover:text-ink',
              notificationsOpen && 'border-accent/30 text-ink',
            )}
            aria-label={`Notifications (${alertCount} open alerts)`}
            aria-expanded={notificationsOpen}
          >
            <Bell className="h-4 w-4" />
            {alertCount > 0 ? (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full border border-base bg-critical px-1 text-[9px] font-bold text-white">
                {alertCount > 9 ? '9+' : alertCount}
              </span>
            ) : null}
          </button>
          {notificationsOpen ? (
            <div className="absolute right-0 top-12 w-[340px] max-w-[calc(100vw-2rem)] animate-fade-up overflow-hidden rounded-xl border border-line bg-[#0B1424] shadow-panel">
              <div className="flex items-center justify-between border-b border-line/70 px-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-ink">Security alerts</p>
                  <p className="text-[10px] text-muted">{alertCount} currently open</p>
                </div>
                <Link
                  to="/alerts"
                  onClick={() => setNotificationsOpen(false)}
                  className="text-[10px] font-medium text-accent hover:underline"
                >
                  View all
                </Link>
              </div>
              <div className="max-h-[330px] overflow-y-auto">
                {alerts.loading && !alerts.data ? (
                  <div className="space-y-2 p-3">
                    {Array.from({ length: 3 }).map((_, index) => (
                      <div key={index} className="skeleton h-14 w-full" />
                    ))}
                  </div>
                ) : alerts.data?.items.length ? (
                  alerts.data.items.map((alert) => (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => {
                        setNotificationsOpen(false)
                        navigate(`/alerts?alert=${alert.id}`)
                      }}
                      className="flex w-full items-start gap-2.5 border-b border-line/40 px-4 py-2.5 text-left transition last:border-b-0 hover:bg-elevated/60"
                    >
                      <span
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ background: SEVERITY_META[alert.severity].hex }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-medium text-ink">{alert.title}</p>
                        <div className="mt-1 flex items-center gap-1.5">
                          <AlertStatusBadge status={alert.status} className="px-1 py-0 text-[8px]" />
                          <span className="text-[9px] text-muted">{relativeTime(alert.created_at)}</span>
                        </div>
                      </div>
                      <SourceBadge source={alert.source_mode} compact className="px-1 py-0 text-[8px]" />
                    </button>
                  ))
                ) : (
                  <div className="px-4 py-8 text-center">
                    <ShieldCheck className="mx-auto mb-2 h-5 w-5 text-success/70" />
                    <p className="text-xs text-muted">No alerts recorded yet.</p>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={cycleAccent}
          title="Cycle accent colour"
          aria-label="Cycle accent colour"
          className="hidden rounded-xl border border-line/70 bg-panel/50 p-2 text-muted transition hover:border-accent/25 hover:text-ink sm:block"
        >
          <Palette className="h-4 w-4" />
        </button>

        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => {
              setUserMenuOpen((open) => !open)
              setNotificationsOpen(false)
            }}
            className={cn(
              'flex items-center gap-2 rounded-xl border border-line/70 bg-panel/50 py-1 pl-1 pr-2 transition hover:border-accent/25',
              userMenuOpen && 'border-accent/30',
            )}
            aria-label="Account menu"
            aria-expanded={userMenuOpen}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-accent/25 to-purple/20 text-[11px] font-semibold text-ink">
              {user?.full_name?.charAt(0).toUpperCase() ?? 'C'}
            </span>
            <span className="hidden text-left sm:block">
              <span className="block max-w-[110px] truncate text-[11px] font-medium leading-tight text-ink">
                {user?.full_name}
              </span>
              <span className="block text-[9px] capitalize leading-tight text-muted">{user?.role}</span>
            </span>
            <ChevronDown className="hidden h-3 w-3 text-muted sm:block" />
          </button>
          {userMenuOpen ? (
            <div className="absolute right-0 top-12 w-60 animate-fade-up overflow-hidden rounded-xl border border-line bg-[#0B1424] shadow-panel">
              <div className="border-b border-line/70 px-4 py-3">
                <p className="truncate text-xs font-semibold text-ink">{user?.full_name}</p>
                <p className="truncate text-[10px] text-muted">{user?.email}</p>
                <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-accent">
                  {user?.role} account
                </p>
              </div>
              <div className="p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false)
                    navigate('/settings')
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-muted transition hover:bg-elevated hover:text-ink"
                >
                  <UserRound className="h-3.5 w-3.5" /> Profile & security
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false)
                    navigate('/settings?tab=appearance')
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-muted transition hover:bg-elevated hover:text-ink"
                >
                  <MonitorCog className="h-3.5 w-3.5" /> Appearance
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false)
                    navigate('/settings')
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-muted transition hover:bg-elevated hover:text-ink"
                >
                  <Settings className="h-3.5 w-3.5" /> Settings
                </button>
                <a
                  href="/api/docs"
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-muted transition hover:bg-elevated hover:text-ink"
                >
                  <BookOpen className="h-3.5 w-3.5" /> API documentation
                </a>
              </div>
              <div className="border-t border-line/70 p-1.5">
                <button
                  type="button"
                  onClick={logout}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-[#FF8A9C] transition hover:bg-critical/10"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign out
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex h-7 items-center justify-between gap-3 border-t border-line/40 bg-panel/25 px-4 text-[9px] text-muted/70 sm:px-5">
        <span className="inline-flex items-center gap-1.5">
          <StatusDot active={connected} />
          {connected ? 'Secure WebSocket connected' : 'Realtime link unavailable'}
          <span className="hidden text-muted/40 sm:inline">·</span>
          <span className="hidden sm:inline">Metadata only — no payload capture</span>
        </span>
        <span className="hidden items-center gap-1.5 sm:inline-flex">
          {monitoring?.running ? (
            <>
              <span className="text-muted/50">Monitoring:</span>
              <span className={monitoring.mode === 'live' ? 'text-success' : 'text-purple'}>
                {monitoring.mode === 'live' ? 'LIVE' : 'SIMULATION'}
              </span>
              <span className="font-mono text-muted/60">
                {monitoring.packets_captured.toLocaleString()} events
              </span>
            </>
          ) : (
            <span>Monitoring idle</span>
          )}
          <span className="text-muted/40">·</span>
          <span className="font-mono tabular-nums">{formatTime(now.toISOString())}</span>
        </span>
      </div>
    </header>
  )
}
