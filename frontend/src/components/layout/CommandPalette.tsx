import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BellRing,
  ClipboardList,
  CornerDownLeft,
  Globe2,
  Search,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react'
import { api } from '../../lib/api'
import { NAV_SECTIONS, SEVERITY_META } from '../../lib/constants'
import { cn, relativeTime } from '../../lib/utils'
import { useApi, useDebounced } from '../../hooks/useApi'
import { EmptyState, InlineLoading } from '../ui/primitives'

interface PaletteEntry {
  key: string
  group: string
  label: string
  sublabel?: string
  icon: LucideIcon
  dot?: string
  action: () => void
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const debounced = useDebounced(query.trim(), 300)
  const shouldSearch = debounced.length >= 2

  const search = useApi(
    `palette:${debounced}`,
    () => api.search(debounced),
    { enabled: open && shouldSearch },
  )

  useEffect(() => {
    if (open) {
      setQuery('')
      setSelected(0)
      window.setTimeout(() => inputRef.current?.focus(), 40)
    }
  }, [open])

  const go = (path: string) => {
    onClose()
    navigate(path)
  }

  const navEntries = useMemo<PaletteEntry[]>(() => {
    const term = query.trim().toLowerCase()
    return NAV_SECTIONS.flatMap((section) =>
      section.items
        .filter((item) => !term || item.label.toLowerCase().includes(term))
        .map((item) => ({
          key: `nav:${item.path}`,
          group: 'Navigate',
          label: item.label,
          sublabel: section.title,
          icon: item.icon,
          action: () => go(item.path),
        })),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, navigate, onClose])

  const searchEntries = useMemo<PaletteEntry[]>(() => {
    if (!shouldSearch || !search.data || search.data.query.trim() !== debounced) return []
    const entries: PaletteEntry[] = []
    for (const threat of search.data.threats) {
      entries.push({
        key: `threat:${threat.id}`,
        group: 'Threat indicators',
        label: threat.label,
        sublabel: `${threat.ip} · ${relativeTime(threat.timestamp)}`,
        icon: ShieldAlert,
        dot: SEVERITY_META[threat.severity].hex,
        action: () => go(`/threats?threat=${threat.id}`),
      })
    }
    for (const alert of search.data.alerts) {
      entries.push({
        key: `alert:${alert.id}`,
        group: 'Security alerts',
        label: alert.label,
        sublabel: `${alert.status} · ${relativeTime(alert.timestamp)}`,
        icon: BellRing,
        dot: SEVERITY_META[alert.severity].hex,
        action: () => go(`/alerts?alert=${alert.id}`),
      })
    }
    for (const incident of search.data.incidents) {
      entries.push({
        key: `incident:${incident.id}`,
        group: 'Incidents',
        label: incident.label,
        sublabel: `${incident.status} · ${relativeTime(incident.timestamp)}`,
        icon: ClipboardList,
        dot: SEVERITY_META[incident.severity].hex,
        action: () => go(`/incidents?incident=${incident.id}`),
      })
    }
    for (const ip of search.data.ips) {
      entries.push({
        key: `ip:${ip}`,
        group: 'IP addresses',
        label: ip,
        sublabel: 'Open IP intelligence',
        icon: Globe2,
        action: () => go(`/ip-intelligence?address=${encodeURIComponent(ip)}`),
      })
    }
    return entries
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.data, debounced, shouldSearch])

  const entries = useMemo(
    () => [...navEntries, ...searchEntries],
    [navEntries, searchEntries],
  )

  useEffect(() => {
    setSelected(0)
  }, [query, entries.length])

  useEffect(() => {
    if (!open) return
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${selected}"]`)
    node?.scrollIntoView({ block: 'nearest' })
  }, [selected, open])

  useEffect(() => {
    if (!open) return
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      } else if (event.key === 'ArrowDown') {
        event.preventDefault()
        setSelected((value) => (entries.length ? (value + 1) % entries.length : 0))
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setSelected((value) => (entries.length ? (value - 1 + entries.length) % entries.length : 0))
      } else if (event.key === 'Enter') {
        event.preventDefault()
        entries[selected]?.action()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, entries, selected, onClose])

  if (!open) return null

  let lastGroup = ''
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh]">
      <button
        type="button"
        aria-label="Close search"
        onClick={onClose}
        className="absolute inset-0 bg-[#03060D]/80 backdrop-blur-sm"
      />
      <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-[#0B1424] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-line/70 px-4">
          <Search className="h-4 w-4 shrink-0 text-accent" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search indicators, IPs, alerts, incidents…"
            className="h-14 w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted/60"
            aria-label="Global search"
            autoComplete="off"
          />
          <kbd className="rounded border border-line/80 bg-elevated px-1.5 py-0.5 font-mono text-[9px] text-muted">
            ESC
          </kbd>
        </div>

        <div ref={listRef} className="max-h-[52vh] overflow-y-auto py-2">
          {shouldSearch && search.loading && !search.data ? (
            <div className="px-4 py-3">
              <InlineLoading label="Searching local records…" />
            </div>
          ) : null}
          {search.error ? (
            <p className="px-4 py-2 text-xs text-[#FF8A9C]">{search.error}</p>
          ) : null}
          {entries.length === 0 && !search.loading ? (
            <EmptyState
              compact
              title={shouldSearch ? 'No matching records' : 'Search CyberXecure'}
              description={
                shouldSearch
                  ? 'Try an IP address, category such as “port scanning”, an alert title or an incident.'
                  : 'Type at least two characters to query indicators, alerts and incidents. Navigate directly using the shortcuts below.'
              }
            />
          ) : null}
          {entries.map((entry, index) => {
            const showGroup = entry.group !== lastGroup
            lastGroup = entry.group
            return (
              <div key={entry.key}>
                {showGroup ? (
                  <p className="px-4 pb-1 pt-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-muted/50">
                    {entry.group}
                  </p>
                ) : null}
                <button
                  type="button"
                  data-index={index}
                  onMouseEnter={() => setSelected(index)}
                  onClick={entry.action}
                  className={cn(
                    'flex w-full items-center gap-3 px-4 py-2.5 text-left transition',
                    selected === index ? 'bg-accent/[0.09]' : 'hover:bg-elevated/60',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border',
                      selected === index
                        ? 'border-accent/30 bg-accent/10 text-accent'
                        : 'border-line bg-elevated/60 text-muted',
                    )}
                  >
                    <entry.icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      {entry.dot ? (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: entry.dot }} />
                      ) : null}
                      <span className="truncate text-xs font-medium text-ink">{entry.label}</span>
                    </span>
                    {entry.sublabel ? (
                      <span className="mt-0.5 block truncate text-[10px] text-muted">{entry.sublabel}</span>
                    ) : null}
                  </span>
                  {selected === index ? (
                    <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-accent/60" />
                  ) : null}
                </button>
              </div>
            )
          })}
        </div>

        <div className="flex items-center justify-between border-t border-line/70 bg-base/40 px-4 py-2 text-[9px] text-muted/70">
          <span className="flex items-center gap-2">
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-line px-1 py-0.5 font-mono">↑</kbd>
              <kbd className="rounded border border-line px-1 py-0.5 font-mono">↓</kbd> navigate
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-line px-1 py-0.5 font-mono">↵</kbd> open
            </span>
          </span>
          <span>Queries the local CyberXecure database</span>
        </div>
      </div>
    </div>
  )
}
