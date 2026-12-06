import { NavLink } from 'react-router-dom'
import {
  ChevronsLeft,
  ChevronsRight,
  CircleDot,
  LogOut,
  Shield,
  ShieldCheck,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { NAV_SECTIONS } from '../../lib/constants'
import { cn } from '../../lib/utils'
import { useAuth } from '../../contexts/AuthContext'
import { useRealtime } from '../../contexts/RealtimeContext'
import { RoleBadge, StatusDot } from '../ui/badges'

export function BrandMark({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-gradient-to-br from-accent/20 via-accent/[0.06] to-purple/10 text-accent shadow-glow">
        <Shield className="h-5 w-5" strokeWidth={2.2} />
        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-[#0D1423] bg-success" />
      </div>
      {!compact ? (
        <div className="min-w-0">
          <p className="font-display text-[15px] font-bold leading-none tracking-[0.14em] text-ink">
            CYBER<span className="text-accent">XECURE</span>
          </p>
          <p className="mt-1.5 text-[9px] font-medium uppercase tracking-[0.24em] text-muted/80">
            Security Operations
          </p>
        </div>
      ) : null}
    </div>
  )
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  alertCount,
}: {
  collapsed: boolean
  onToggleCollapse: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
  alertCount: number
}) {
  const { user, logout } = useAuth()
  const { connected, monitoring } = useRealtime()

  const modeLabel = monitoring?.running
    ? monitoring.mode === 'live'
      ? 'Live capture active'
      : 'Simulation active'
    : 'Monitoring idle'

  return (
    <>
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-[#03060D]/70 backdrop-blur-sm lg:hidden"
        />
      ) : null}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-line/70 bg-sidebar/95 backdrop-blur-xl transition-[width,transform] duration-200',
          collapsed ? 'w-[76px]' : 'w-[264px]',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        <div className={cn('flex h-16 items-center border-b border-line/60', collapsed ? 'justify-center px-3' : 'justify-between px-4')}>
          <BrandMark compact={collapsed} />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-lg p-1.5 text-muted hover:bg-elevated hover:text-ink lg:hidden"
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleCollapse}
              className={cn(
                'hidden rounded-lg p-1.5 text-muted transition hover:bg-elevated hover:text-ink lg:inline-flex',
                collapsed && 'hidden',
              )}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>
          </div>
        </div>

        <nav className={cn('min-h-0 flex-1 overflow-y-auto py-3', collapsed ? 'px-2' : 'px-3')}>
          {NAV_SECTIONS.map((section) => (
            <div key={section.title} className="mb-3.5">
              {!collapsed ? (
                <p className="mb-1.5 px-3 text-[9px] font-semibold uppercase tracking-[0.2em] text-muted/55">
                  {section.title}
                </p>
              ) : (
                <div className="mx-auto mb-2 h-px w-6 bg-line/60" />
              )}
              <div className="space-y-0.5">
                {section.items.map((item) => (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.end}
                    onClick={onCloseMobile}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      cn('group nav-link', isActive && 'nav-link-active', collapsed && 'justify-center px-0')
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={cn(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition',
                            isActive
                              ? 'bg-accent/15 text-accent'
                              : 'text-muted/80 group-hover:text-accent',
                          )}
                        >
                          <item.icon className="h-[17px] w-[17px]" strokeWidth={1.9} />
                        </span>
                        {!collapsed ? (
                          <>
                            <span className="min-w-0 flex-1 truncate">{item.label}</span>
                            {item.badge === 'alerts' && alertCount > 0 ? (
                              <span className="flex h-5 min-w-5 items-center justify-center rounded-full border border-critical/30 bg-critical/15 px-1.5 text-[10px] font-semibold tabular-nums text-[#FF8A9C]">
                                {alertCount > 99 ? '99+' : alertCount}
                              </span>
                            ) : null}
                          </>
                        ) : item.badge === 'alerts' && alertCount > 0 ? (
                          <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-critical" />
                        ) : null}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className={cn('border-t border-line/60 p-3', collapsed && 'px-2')}>
          {!collapsed ? (
            <div className="mb-2 rounded-xl border border-line/70 bg-base/40 p-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  {connected ? <Wifi className="h-3 w-3 text-success" /> : <WifiOff className="h-3 w-3 text-muted" />}
                  {connected ? 'Realtime link' : 'Reconnecting'}
                </span>
                <StatusDot active={connected} />
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-[11px]">
                <CircleDot className={cn('h-3 w-3', monitoring?.running ? 'text-accent' : 'text-muted/60')} />
                <span className={monitoring?.running ? 'text-ink/90' : 'text-muted'}>{modeLabel}</span>
              </div>
              {monitoring?.running ? (
                <p className="mt-1 pl-[18px] font-mono text-[10px] text-muted/70">
                  {monitoring.packets_captured.toLocaleString()} events
                  {monitoring.mode === 'simulation' ? ' · simulated' : ''}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className={cn('flex items-center gap-2.5', collapsed && 'justify-center')}>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated text-xs font-semibold text-accent">
              {user?.full_name?.charAt(0).toUpperCase() ?? 'C'}
            </div>
            {!collapsed ? (
              <>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-ink">{user?.full_name}</p>
                  <p className="truncate text-[10px] text-muted">{user ? user.role : 'guest'}</p>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="rounded-lg p-1.5 text-muted transition hover:bg-elevated hover:text-critical"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={logout}
                title="Sign out"
                aria-label="Sign out"
                className="rounded-lg p-1.5 text-muted hover:text-critical"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {!collapsed ? (
            <div className="mt-3 flex items-center justify-between border-t border-line/50 pt-2.5 text-[9px] text-muted/50">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-2.5 w-2.5" /> Local-first
              </span>
              <span className="font-mono">v1.0.0</span>
            </div>
          ) : null}

          {collapsed ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="mt-2 flex w-full items-center justify-center rounded-lg py-1.5 text-muted hover:bg-elevated hover:text-ink"
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </aside>
    </>
  )
}
