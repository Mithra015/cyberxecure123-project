import { useEffect, useMemo, useState, type ComponentType } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Network,
  Play,
  Radar,
  RefreshCw,
  ScanLine,
  Search,
  ShieldCheck,
  SquareTerminal,
  Terminal,
  XCircle,
} from 'lucide-react'
import {
  Button,
  Checkbox,
  DataNotice,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Modal,
  PageHeader,
  Pagination,
  Panel,
  SectionHeader,
  Select,
  StatCard,
  TableSkeleton,
  TextInput,
} from '../components/ui/primitives'
import { ProtocolBadge } from '../components/ui/badges'
import { useApi } from '../hooks/useApi'
import { api } from '../lib/api'
import { cn, errorMessage, formatDateTime, formatNumber, relativeTime, titleCase } from '../lib/utils'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import type { Scan, ScanHost } from '../types/api'

const SCAN_TYPES = [
  { value: 'quick' as const, label: 'Quick', description: '25 common service ports' },
  { value: 'services' as const, label: 'Services', description: '30 common service ports' },
  { value: 'custom' as const, label: 'Custom', description: 'Your own port list' },
]

const TARGET_SUGGESTIONS = ['127.0.0.1', '192.168.1.0/24', '10.0.0.0/24']

const STATUS_META: Record<
  Scan['status'],
  { label: string; className: string; icon: ComponentType<{ className?: string }> }
> = {
  pending: { label: 'Pending', className: 'border-cyan/25 bg-cyan/[0.07] text-cyan', icon: Clock3 },
  running: { label: 'Running', className: 'border-purple/25 bg-purple/[0.08] text-purple', icon: InlineLoadingIcon },
  completed: { label: 'Completed', className: 'border-success/25 bg-success/[0.07] text-success', icon: CheckCircle2 },
  failed: { label: 'Failed', className: 'border-critical/25 bg-critical/[0.07] text-[#FF8A9C]', icon: XCircle },
}

// Inline spinner glyph keeps status badges consistent without a custom component import.
function InlineLoadingIcon({ className }: { className?: string }) {
  return <RefreshCw className={cn('animate-spin', className)} />
}

function parsePorts(input: string): { ports: number[]; error: string | null } {
  const tokens = input
    .split(/[\s,;]+/)
    .map((token) => token.trim())
    .filter(Boolean)
  const ports = new Set<number>()
  for (const token of tokens) {
    const range = /^(\d+)\s*-\s*(\d+)$/.exec(token)
    if (range) {
      const start = Number(range[1])
      const end = Number(range[2])
      if (start < 1 || end > 65535 || start > end) {
        return { ports: [], error: `Invalid port range "${token}". Use 1–65535.` }
      }
      for (let port = start; port <= end; port += 1) ports.add(port)
    } else if (/^\d+$/.test(token)) {
      const port = Number(token)
      if (port < 1 || port > 65535) {
        return { ports: [], error: `Port ${port} is outside 1–65535.` }
      }
      ports.add(port)
    } else {
      return { ports: [], error: `"${token}" is not a port or range.` }
    }
    if (ports.size > 100) {
      return { ports: [], error: 'Custom scans are limited to 100 ports.' }
    }
  }
  if (!ports.size) return { ports: [], error: 'Provide at least one port for a custom scan.' }
  return { ports: [...ports].sort((a, b) => a - b), error: null }
}

export function NetworkScannerPage() {
  const toast = useToast()
  const { canWrite } = useAuth()

  const [target, setTarget] = useState('127.0.0.1')
  const [scanType, setScanType] = useState<'quick' | 'services' | 'custom'>('quick')
  const [portInput, setPortInput] = useState('22, 80, 443, 445, 3389')
  const [authorized, setAuthorized] = useState(false)
  const [starting, setStarting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [offset, setOffset] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hostFilter, setHostFilter] = useState('')

  const appInfo = useApi('scanner:app-info', () => api.appInfo())
  const list = useApi(`scanner:list:${offset}`, () => api.scans(20, offset), { pollMs: 5000 })
  const detail = useApi(`scanner:detail:${selectedId ?? 'none'}`, () => api.scan(selectedId as string), {
    enabled: Boolean(selectedId),
    pollMs: 4000,
  })

  const activeScan = useMemo(
    () => list.data?.items.find((scan) => scan.status === 'pending' || scan.status === 'running'),
    [list.data],
  )

  useEffect(() => {
    if (detail.data && (detail.data.status === 'completed' || detail.data.status === 'failed')) {
      list.refresh()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.data?.status])

  const submit = async () => {
    setFormError(null)
    const value = target.trim()
    if (!value) {
      setFormError('Enter a private IPv4 address or CIDR range.')
      return
    }
    if (!authorized) {
      setFormError('You must confirm authorization before starting a scan.')
      return
    }
    let ports: number[] | undefined
    if (scanType === 'custom') {
      const parsed = parsePorts(portInput)
      if (parsed.error) {
        setFormError(parsed.error)
        return
      }
      ports = parsed.ports
    }
    setStarting(true)
    try {
      const scan = await api.startScan({
        target: value,
        scan_type: scanType,
        authorized_confirmed: true,
        ports,
      })
      toast.success('Scan queued', `Target ${scan.target} is being assessed with the safe local scanner.`)
      setSelectedId(scan.id)
      list.refresh()
    } catch (error) {
      const message = errorMessage(error)
      setFormError(message)
      toast.error('Scan could not start', message)
    } finally {
      setStarting(false)
    }
  }

  const scans = list.data?.items ?? []
  const selected = detail.data
  const allowlist = appInfo.data?.scanner_allowlist ?? []

  const filteredHosts: ScanHost[] = useMemo(() => {
    const hosts = selected?.results ?? []
    const term = hostFilter.trim().toLowerCase()
    if (!term) return hosts
    return hosts.filter(
      (host) =>
        host.ip.includes(term) ||
        (host.hostname ?? '').toLowerCase().includes(term) ||
        host.ports.some(
          (port) =>
            String(port.port).includes(term) ||
            port.service.toLowerCase().includes(term) ||
            port.product.toLowerCase().includes(term),
        ),
    )
  }, [selected, hostFilter])

  const totalPorts = selected?.results?.reduce((sum, host) => sum + host.ports.length, 0) ?? 0

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Authorized assessment"
        title="Network scanner"
        description="Discover live hosts and open service ports inside explicitly authorized private ranges. Public targets are rejected by the backend before any probe is made."
        icon={Radar}
        actions={
          <>
            <IconButton label="Refresh scan history" icon={RefreshCw} onClick={list.refresh} />
            {activeScan ? (
              <span className="inline-flex h-9 items-center gap-2 rounded-xl border border-purple/25 bg-purple/[0.07] px-3 text-[11px] text-purple">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Scan in progress
              </span>
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Scanner engine"
          value={appInfo.data ? (appInfo.data.nmap_available ? 'Nmap' : 'Python TCP') : '—'}
          icon={Terminal}
          tone={appInfo.data?.nmap_available ? 'success' : 'cyan'}
          hint={
            appInfo.data?.nmap_available
              ? 'Nmap detected; TCP connect scans enabled'
              : 'Bounded TCP connect fallback; no Nmap required'
          }
          loading={appInfo.loading && !appInfo.data}
        />
        <StatCard
          label="Allowed networks"
          value={allowlist.length ? formatNumber(allowlist.length) : '—'}
          icon={ShieldCheck}
          tone="success"
          hint="Private ranges configured by the backend"
          loading={appInfo.loading && !appInfo.data}
        />
        <StatCard
          label="Scan records"
          value={list.data ? formatNumber(list.data.total) : '—'}
          icon={ScanLine}
          tone="purple"
          hint="Stored authorized scan results"
          loading={list.loading && !list.data}
        />
        <StatCard
          label="Active scan"
          value={activeScan ? titleCase(activeScan.status) : 'Idle'}
          icon={activeScan ? RefreshCw : CheckCircle2}
          tone={activeScan ? 'warning' : 'neutral'}
          hint={activeScan ? activeScan.target : 'No scan currently running'}
          loading={list.loading && !list.data}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel className="xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 px-4 py-3.5">
            <SectionHeader
              title="New authorized scan"
              subtitle="Private IPv4 addresses and CIDR ranges only. Every scan is recorded with the confirming user."
            />
            <span className="rounded-md border border-warning/25 bg-warning/[0.06] px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.1em] text-[#FFD08A]">
              Authorization gate
            </span>
          </div>

          <div className="space-y-4 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field
                label="Target address or CIDR"
                required
                hint="Examples: 192.168.1.20, 10.0.0.0/24, 127.0.0.1."
              >
                <div className="relative">
                  <Network className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/70" />
                  <TextInput
                    value={target}
                    onChange={(event) => setTarget(event.target.value)}
                    placeholder="192.168.1.0/24"
                    className="pl-9 font-mono"
                    spellCheck={false}
                    autoComplete="off"
                  />
                </div>
              </Field>
              <Field label="Scan profile" hint={SCAN_TYPES.find((item) => item.value === scanType)?.description}>
                <Select
                  value={scanType}
                  onChange={(event) => setScanType(event.target.value as typeof scanType)}
                >
                  {SCAN_TYPES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label} — {item.description}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {TARGET_SUGGESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setTarget(item)}
                  className="rounded-md border border-line/70 bg-base/40 px-2 py-1 font-mono text-[10px] text-muted transition hover:border-accent/30 hover:text-accent"
                >
                  {item}
                </button>
              ))}
              {allowlist.map((item) => (
                <span
                  key={item}
                  className="rounded-md border border-line/40 bg-base/20 px-2 py-1 font-mono text-[10px] text-muted/60"
                  title="Backend allowlist entry"
                >
                  {item}
                </span>
              ))}
            </div>

            {scanType === 'custom' ? (
              <Field
                label="Custom ports"
                required
                hint="Comma or space separated ports and ranges, e.g. 22, 80, 443, 8000-8100. Maximum 100 ports."
              >
                <TextInput
                  value={portInput}
                  onChange={(event) => setPortInput(event.target.value)}
                  placeholder="22, 80, 443, 8000-8010"
                  className="font-mono"
                  spellCheck={false}
                />
              </Field>
            ) : null}

            <div className="rounded-xl border border-warning/20 bg-warning/[0.05] p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#FFD08A]">
                <AlertTriangle className="h-3.5 w-3.5" /> Explicit authorization required
              </p>
              <p className="mt-1 text-[10px] leading-relaxed text-muted">
                Only scan hosts you own or have written permission to test. The backend rejects public and
                non-allowlisted targets, but technical controls do not replace authorization. Aggressive
                or stealth scan modes are not implemented.
              </p>
              <div className="mt-2.5">
                <Checkbox
                  checked={authorized}
                  onChange={setAuthorized}
                  disabled={!canWrite}
                  label="I confirm I am authorized to scan the target and that this action is lawful."
                />
              </div>
            </div>

            {formError ? (
              <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical/[0.07] px-3 py-2 text-[11px] text-[#FF9AAB]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="leading-relaxed">{formError}</span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 border-t border-line/50 pt-3">
              <Button
                variant="primary"
                icon={Play}
                loading={starting}
                disabled={!canWrite || Boolean(activeScan)}
                onClick={submit}
              >
                Start authorized scan
              </Button>
              {activeScan ? (
                <span className="text-[10px] text-muted">
                  Wait for the active scan of {activeScan.target} to finish.
                </span>
              ) : null}
              {!canWrite ? (
                <span className="text-[10px] text-muted">
                  Viewer role: scanning requires a Security Analyst account.
                </span>
              ) : null}
              <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] text-muted">
                <SquareTerminal className="h-3 w-3" />
                {appInfo.data?.nmap_available ? 'nmap_tcp_connect' : 'python_tcp_connect'}
              </span>
            </div>
          </div>
        </Panel>

        <Panel className="p-4">
          <SectionHeader title="Scanner guard-rails" subtitle="Enforced by the backend on every request" />
          <ul className="mt-3 space-y-2 text-[11px]">
            {[
              'Targets must resolve to literal private IPv4 addresses or CIDR ranges.',
              'Public, global and non-allowlisted ranges are rejected before probing.',
              'Host count is capped by the configured scanner_max_hosts limit.',
              'Only TCP connect assessment is used; no exploit or payload delivery.',
              'Custom scans accept at most 100 ports per request.',
              'One scan may run at a time; requests are rate limited.',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2 text-muted">
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-success/80" />
                <span className="leading-relaxed">{item}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 rounded-lg border border-line/60 bg-base/25 px-2.5 py-2 text-[10px] leading-relaxed text-muted">
            A scan identifies reachable services; it does not determine whether a host is vulnerable or
            compromised. Correlate results with monitoring and change records.
          </div>
        </Panel>
      </div>

      <Panel className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 px-4 py-3.5">
          <SectionHeader
            title="Scan history"
            subtitle={`${list.data?.total ?? 0} authorized scans recorded`}
          />
          <span className="text-[10px] text-muted">
            Results are stored locally and visible to all roles.
          </span>
        </div>

        {list.loading && !list.data ? (
          <TableSkeleton rows={6} columns={6} />
        ) : list.error ? (
          <ErrorState message={list.error} onRetry={list.refresh} compact />
        ) : scans.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="data-table min-w-[880px]">
                <thead>
                  <tr>
                    <th>Created</th>
                    <th>Target</th>
                    <th>Profile</th>
                    <th>Status</th>
                    <th>Method</th>
                    <th className="text-right">Hosts</th>
                    <th className="text-right">Open ports</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {scans.map((scan) => {
                    const meta = STATUS_META[scan.status]
                    const StatusIcon = meta.icon
                    return (
                      <tr
                        key={scan.id}
                        className="cursor-pointer"
                        onClick={() => setSelectedId(scan.id)}
                      >
                        <td className="whitespace-nowrap">
                          <span className="block text-[11px] text-ink/85">{formatDateTime(scan.created_at)}</span>
                          <span className="text-[9px] text-muted/60">{relativeTime(scan.created_at)}</span>
                        </td>
                        <td className="font-mono text-[11px] text-ink/90">{scan.target}</td>
                        <td className="text-[11px] capitalize text-muted">{scan.scan_type}</td>
                        <td>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em]',
                              meta.className,
                            )}
                          >
                            <StatusIcon className="h-2.5 w-2.5" />
                            {meta.label}
                          </span>
                        </td>
                        <td className="max-w-[200px] truncate font-mono text-[10px] text-muted">
                          {scan.method}
                        </td>
                        <td className="text-right font-mono text-[11px] text-ink/85">
                          {formatNumber(scan.hosts_found)}
                        </td>
                        <td className="text-right font-mono text-[11px] text-ink/85">
                          {formatNumber(scan.open_ports)}
                        </td>
                        <td><ChevronRight className="h-3.5 w-3.5 text-muted/40" /></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <Pagination total={list.data!.total} limit={list.data!.limit} offset={list.data!.offset} onChange={setOffset} />
          </>
        ) : (
          <EmptyState
            icon={Radar}
            title="No scans recorded"
            description="Run an authorized scan against a lab host or private range to populate the history."
          />
        )}
      </Panel>

      <Modal
        open={Boolean(selectedId)}
        onClose={() => setSelectedId(null)}
        title={selected ? `Scan ${selected.target}` : 'Scan result'}
        description={
          selected
            ? `${titleCase(selected.scan_type)} profile · created ${formatDateTime(selected.created_at)}`
            : 'Loading scan result…'
        }
        icon={Radar}
        size="xl"
        footer={
          <>
            {selected?.status === 'completed' ? (
              <span className="mr-auto text-[10px] text-muted">
                Completed {selected.completed_at ? formatDateTime(selected.completed_at) : '—'}
              </span>
            ) : null}
            <Button variant="secondary" onClick={() => setSelectedId(null)}>
              Close
            </Button>
          </>
        }
      >
        {detail.loading && !selected ? (
          <div className="space-y-3">
            <div className="skeleton h-6 w-56" />
            <div className="skeleton h-24 w-full" />
            <div className="skeleton h-40 w-full" />
          </div>
        ) : detail.error && !selected ? (
          <ErrorState message={detail.error} onRetry={detail.refresh} compact />
        ) : selected ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {(() => {
                const meta = STATUS_META[selected.status]
                const Icon = meta.icon
                return (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em]',
                      meta.className,
                    )}
                  >
                    <Icon className="h-2.5 w-2.5" />
                    {meta.label}
                  </span>
                )
              })()}
              <span className="rounded-md border border-line bg-elevated/60 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                {selected.method}
              </span>
              <span className="rounded-md border border-success/25 bg-success/[0.06] px-2 py-0.5 text-[9px] uppercase tracking-[0.1em] text-success">
                Authorization recorded
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <DetailStat label="Hosts found" value={formatNumber(selected.hosts_found)} />
              <DetailStat label="Open ports" value={formatNumber(selected.open_ports)} />
              <DetailStat
                label="Started"
                value={selected.started_at ? formatDateTime(selected.started_at) : 'Pending'}
              />
              <DetailStat
                label="Completed"
                value={selected.completed_at ? formatDateTime(selected.completed_at) : '—'}
              />
            </div>

            {selected.status === 'running' || selected.status === 'pending' ? (
              <div className="flex items-center gap-2 rounded-xl border border-purple/25 bg-purple/[0.05] px-3 py-2.5 text-[11px] text-[#C4B0FF]">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Scan in progress. This view refreshes automatically every few seconds.
              </div>
            ) : null}

            {selected.error ? (
              <div className="flex items-start gap-2 rounded-xl border border-critical/25 bg-critical/[0.06] px-3 py-2.5 text-[11px] text-[#FF9AAB]">
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="leading-relaxed">{selected.error}</span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                Hosts and services ({filteredHosts.length})
              </p>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted/70" />
                <input
                  value={hostFilter}
                  onChange={(event) => setHostFilter(event.target.value)}
                  placeholder="Filter hosts or services…"
                  className="h-8 w-52 rounded-lg border border-line bg-base/60 pl-8 pr-2 text-xs text-ink placeholder:text-muted/60 focus:border-accent/60 focus:outline-none"
                />
              </div>
            </div>

            {selected.status === 'completed' && !selected.results?.length ? (
              <EmptyState
                compact
                icon={Network}
                title="No responsive hosts"
                description="No host answered on the selected ports. Confirm the target is up and that the chosen ports are appropriate."
              />
            ) : filteredHosts.length ? (
              <div className="space-y-3">
                {filteredHosts.map((host) => (
                  <div key={host.ip} className="overflow-hidden rounded-xl border border-line/60">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/50 bg-base/30 px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-md border border-accent/20 bg-accent/[0.07] text-accent">
                          <Network className="h-3 w-3" />
                        </span>
                        <span className="font-mono text-xs font-medium text-ink">{host.ip}</span>
                        {host.hostname ? (
                          <span className="text-[10px] text-muted">{host.hostname}</span>
                        ) : null}
                      </div>
                      <span className="text-[10px] text-muted">
                        {host.ports.length} open port{host.ports.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    {host.ports.length ? (
                      <div className="overflow-x-auto">
                        <table className="data-table min-w-[520px]">
                          <thead>
                            <tr>
                              <th>Port</th>
                              <th>State</th>
                              <th>Service</th>
                              <th>Product / version</th>
                            </tr>
                          </thead>
                          <tbody>
                            {host.ports.map((port) => (
                              <tr key={port.port}>
                                <td className="font-mono text-xs text-ink/90">{port.port}</td>
                                <td>
                                  <span className="rounded border border-success/25 bg-success/[0.07] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.08em] text-success">
                                    {port.state}
                                  </span>
                                </td>
                                <td className="text-[11px] text-muted">{port.service || 'unknown'}</td>
                                <td className="text-[11px] text-muted">
                                  {[port.product, port.version].filter(Boolean).join(' ') || 'Not identified'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="px-3 py-3 text-[10px] text-muted">
                        Host responded but no selected ports were open.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : selected.status === 'completed' ? (
              <EmptyState compact title="No hosts match the filter" description="Clear the filter to view all results." />
            ) : null}

            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line/60 bg-base/25 px-3 py-2 text-[10px] text-muted">
              <ProtocolBadge protocol="TCP" />
              <span>
                {totalPorts} open TCP port{totalPorts === 1 ? '' : 's'} across{' '}
                {selected.results?.length ?? 0} responsive host
                {(selected.results?.length ?? 0) === 1 ? '' : 's'}.
              </span>
            </div>
          </div>
        ) : null}
      </Modal>

      <DataNotice className="mt-4">
        Scanning is restricted to the backend allowlist of private networks and requires explicit
        authorization confirmation. Open ports are observations, not vulnerabilities. Do not scan networks
        you do not own or have permission to test.
      </DataNotice>
    </div>
  )
}

function DetailStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line/60 bg-base/25 p-2.5">
      <p className="text-[9px] uppercase tracking-[0.12em] text-muted/70">{label}</p>
      <p className="mt-1 truncate text-[11px] text-ink/90">{value}</p>
    </div>
  )
}
