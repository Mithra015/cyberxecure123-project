import { useCallback, useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { api } from '../../lib/api'
import { useApi } from '../../hooks/useApi'
import { useRealtime } from '../../contexts/RealtimeContext'
import { cn } from '../../lib/utils'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import { CommandPalette } from './CommandPalette'

const SIDEBAR_KEY = 'cyberguard.sidebar'

export function AppShell() {
  const { signal } = useRealtime()
  const [collapsed, setCollapsed] = useState<boolean>(() => localStorage.getItem(SIDEBAR_KEY) === 'collapsed')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)

  const alertStats = useApi('shell-alert-stats', () => api.alertStats('all'), {
    pollMs: 30000,
  })

  // Refresh alert counts when realtime traffic signals new detections.
  useEffect(() => {
    if (signal > 0 && signal % 10 === 0) alertStats.refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signal])

  const toggleCollapsed = useCallback(() => {
    setCollapsed((current) => {
      const next = !current
      localStorage.setItem(SIDEBAR_KEY, next ? 'collapsed' : 'expanded')
      return next
    })
  }, [])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((open) => !open)
      }
      if (event.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const statuses = alertStats.data?.statuses ?? {}
  const openAlerts = (statuses.new ?? 0) + (statuses.acknowledged ?? 0) + (statuses.investigating ?? 0)

  return (
    <div className="min-h-screen bg-base text-ink">
      <Sidebar
        collapsed={collapsed && !mobileOpen}
        onToggleCollapse={toggleCollapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        alertCount={openAlerts}
      />
      <div className={cn('flex min-h-screen min-w-0 flex-col transition-[padding] duration-200 lg:pl-[264px]', collapsed && 'lg:pl-[76px]')}>
        <TopBar
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenMobileNav={() => setMobileOpen(true)}
          alertCount={openAlerts}
        />
        <main className="mx-auto w-full max-w-[1600px] flex-1 px-3 py-5 sm:px-5 sm:py-6">
          <Outlet />
        </main>
        <footer className="mx-auto w-full max-w-[1600px] border-t border-line/40 px-4 py-4 text-[10px] text-muted/55 sm:px-5">
          <div className="flex flex-col items-start justify-between gap-1.5 sm:flex-row sm:items-center">
            <p>
              CyberXecure · SOC demonstration platform · Indicators are rule-based signals, not confirmed
              attacks.
            </p>
            <p className="font-mono">Metadata-only · Local-first · v1.0.0</p>
          </div>
        </footer>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  )
}
