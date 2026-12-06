import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CircleDot,
  FlaskConical,
  Info,
  Network,
  Play,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Square,
  Waves,
} from 'lucide-react'
import {
  Button,
  Checkbox,
  DataNotice,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  InlineLoading,
  PageHeader,
  Pagination,
  Panel,
  SearchInput,
  SectionHeader,
  SegmentedControl,
  Select,
  StatCard,
  TableSkeleton,
} from '../components/ui/primitives'
import { IPAddress, ProtocolBadge, SourceBadge, StatusDot } from '../components/ui/badges'
import { useApi, useDebounced } from '../hooks/useApi'
import { api } from '../lib/api'
import { SCENARIOS } from '../lib/constants'
import { cn, formatBytes, formatDateTime, formatNumber, formatTime, relativeTime, titleCase } from '../lib/utils'
import { useAuth } from '../contexts/AuthContext'
import { useRealtime } from '../contexts/RealtimeContext'
import { useToast } from '../contexts/ToastContext'
import type { MonitoringStatus, SourceFilter } from '../types/api'

const MODE_OPTIONS = [
  { value: 'simulation' as const, label: 'Simulation', icon: FlaskConical },
  { value: 'live' as const, label: 'Live capture', icon: Radio },
]

const SOURCE_OPTIONS: Array<{ value: SourceFilter; label: string }> = [
  { value: 'all', label: 'All sources' },
  { value: 'live', label: 'Live' },
  { value: 'simulation', label: 'Simulation' },
]

const SIMULATION_SCENARIOS = [
  { value: 'mixed', label: 'Mixed activity' },
  { value: 'normal', label: 'Normal baseline' },
  { value: 'port_scan', label: 'Port scan' },
  { value: 'dns_anomaly', label: 'DNS anomaly' },
  { value: 'brute_force', label: 'Brute force' },
  { value: 'traffic_spike', label: 'Traffic spike' },
]

export function LiveMonitoringPage() {
  const toast = useToast()
  const { canWrite } = useAuth()
  const { connected, packets: realtimePackets, monitoring: realtimeMonitoring, clearPackets } = useRealtime()

  const status = useApi<MonitoringStatus>('monitoring:status', () => api.monitoringStatus(), {
    pollMs: 5000,
  })
  const interfaces = useApi('monitoring:interfaces', () => api.interfaces())

  const [mode, setMode] = useState<'live' | 'simulation'>('simulation')
  const [interfaceName, setInterfaceName] = useState('')
  const [scenario, setScenario] = useState('mixed')
  const [intensity, setIntensity] = useState('medium')
  const [authorized, setAuthorized] = useState(false)
  const [starting, setStarting] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const [source, setSource] = useState<SourceFilter>('all')
  const [protocol, setProtocol] = useState('')
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const [bursting, setBursting] = useState<string | null>(null)
  const debouncedSearch = useDebounced(search, 400)

  const packets = useApi(
    `monitoring:packets:${source}:${protocol}:${debouncedSearch}:${offset}`,
    () =>
      api.packets({
        source,
        protocol: protocol || undefined,
        search: debouncedSearch || undefined,
        limit: 50,
        offset,
      }),
    { pollMs: 6000 },
  )

  const current = realtimeMonitoring ?? status.data

  useEffect(() => {
    if (status.data?.mode) setMode(status.data.mode)
  }, [status.data?.mode])

  useEffect(() => {
    if (interfaceName || !interfaces.data?.length) return
    const preferred =
      interfaces.data.find((item) => item.is_up && !item.is_loopback && item.ipv4) ??
      interfaces.data.find((item) => item.is_up) ??
      interfaces.data[0]
    if (preferred) setInterfaceName(preferred.name)
  }, [interfaces.data, interfaceName])

  useEffect(() => {
    setOffset(0)
  }, [source, protocol, debouncedSearch])

  const start = async () => {
    setActionError(null)
    if (mode === 'live' && !authorized) {
      setActionError('Confirm that you are authorized to capture traffic on the selected interface.')
      return
    }
    if (mode === 'live' && !interfaceName) {
      setActionError('Select a network interface before starting live capture.')
      return
    }
    setStarting(true)
    try {
      const result = await api.startMonitoring({
        mode,
        interface: mode === 'live' ? interfaceName : null,
        scenario,
        intensity,
        confirmed_authorized: authorized,
      })
      status.setData(result)
      toast.success(
        mode === 'live' ? 'Live monitoring started' : 'Simulation started',
        mode === 'live'
          ? `Capturing metadata on ${result.interface}.`
          : 'Synthetic metadata is being generated. No packets are transmitted.',
      )
      status.refresh()
      packets.refresh()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Monitoring could not start.'
      setActionError(message)
      toast.error('Monitoring could not start', message)
    } finally {
      setStarting(false)
    }
  }

  const stop = async () => {
    setStopping(true)
    try {
      const result = await api.stopMonitoring()
      status.setData(result)
      toast.info('Monitoring stopped', 'No further events will be ingested until you start again.')
      status.refresh()
      packets.refresh()
    } catch (error) {
      toast.error('Could not stop monitoring', error instanceof Error ? error.message : undefined)
    } finally {
      setStopping(false)
    }
  }

  const runBurst = async (scenarioId: string) => {
    setBursting(scenarioId)
    try {
      const result = await api.simulate(scenarioId)
      toast.success(
        'Synthetic burst generated',
        `${result.new_indicators} new indicator${result.new_indicators === 1 ? '' : 's'} created. ${result.notice}`,
      )
      status.refresh()
      packets.refresh()
    } catch (error) {
      toast.error('Simulation failed', error instanceof Error ? error.message : undefined)
    } finally {
      setBursting(null)
    }
  }

  const liveSupported = current?.live_supported ?? false
  const npcapAvailable = current?.npcap_available ?? false
  const captureBackend = current?.capture_backend ?? 'unknown'

  const interfaceOptions = useMemo(() => interfaces.data ?? [], [interfaces.data])

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Network telemetry"
        title="Live network monitoring"
        description="Control capture, watch the realtime feed and inspect packet metadata. Live and simulated events are permanently labelled at ingestion."
        icon={Activity}
        actions={
          <>
            <span className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-panel/60 px-3 text-[11px] text-muted">
              <StatusDot active={connected} /> {connected ? 'Realtime link up' : 'Realtime offline'}
            </span>
            {current?.running ? (
              <Button variant="danger" icon={Square} loading={stopping} onClick={stop}>
                Stop monitoring
              </Button>
            ) : null}
          </>
        }
      />

      {current?.running ? (
        <div
          className={cn(
            'mb-4 flex flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[11px]',
            current.mode === 'live'
              ? 'border-success/25 bg-success/[0.06] text-[#7EE7C0]'
              : 'border-purple/25 bg-purple/[0.07] text-[#C4B0FF]',
          )}
        >
          <CircleDot className="h-3.5 w-3.5" />
          <span className="font-medium">
            {current.mode === 'live' ? 'Live capture is running' : 'Simulation is running'}
          </span>
          <span className="text-muted">·</span>
          <span>
            {current.mode === 'live'
              ? `Interface ${current.interface ?? 'unknown'}`
              : `Scenario ${current.scenario ?? 'mixed'} · ${formatNumber(current.packets_captured)} synthetic events`}
          </span>
          <span className="text-muted">·</span>
          <span>Started {formatDateTime(current.started_at)}</span>
          {current.mode === 'simulation' ? (
            <span className="rounded-md border border-purple/30 bg-purple/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em]">
              No packets transmitted
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Capture state"
          value={current?.running ? (current.mode === 'live' ? 'Live' : 'Simulation') : 'Idle'}
          icon={Radio}
          tone={current?.running ? 'success' : 'neutral'}
          hint={current?.running ? `Interface: ${current.interface ?? 'n/a'}` : 'Start a session below'}
          loading={status.loading && !current}
        />
        <StatCard
          label="Events captured"
          value={current ? formatNumber(current.packets_captured) : '—'}
          icon={Activity}
          tone="cyan"
          hint="This monitoring session"
          loading={status.loading && !current}
        />
        <StatCard
          label="Packet metadata"
          value={packets.data ? formatNumber(packets.data.total) : '—'}
          icon={Network}
          tone="purple"
          hint={`Filter: ${source === 'all' ? 'all sources' : source}`}
          loading={packets.loading && !packets.data}
        />
        <StatCard
          label="Capture backend"
          value={npcapAvailable ? 'Ready' : 'Simulation only'}
          icon={ShieldCheck}
          tone={npcapAvailable ? 'success' : 'warning'}
          hint={captureBackend}
          loading={status.loading && !current}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel className="xl:col-span-2">
          <div className="flex items-start justify-between gap-3 border-b border-line/60 px-4 py-3.5">
            <SectionHeader
              title="Capture controls"
              subtitle="Analyst permission required. All sessions are explicitly confirmed."
            />
            {!canWrite ? (
              <span className="rounded-md border border-line bg-elevated px-2 py-1 text-[9px] uppercase tracking-[0.1em] text-muted">
                Read-only role
              </span>
            ) : null}
          </div>
          <div className="space-y-4 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <span className="label">Capture mode</span>
                <SegmentedControl
                  options={MODE_OPTIONS}
                  value={mode}
                  onChange={(value) => {
                    setMode(value)
                    setActionError(null)
                  }}
                  className="w-full"
                />
                <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
                  {mode === 'live'
                    ? 'Reads packet headers from an authorized interface. Npcap is required on Windows.'
                    : 'Generates synthetic metadata locally for demonstrations and training.'}
                </p>
              </div>
              <Field label="Monitoring intensity">
                <Select
                  value={intensity}
                  onChange={(event) => setIntensity(event.target.value)}
                  disabled={mode === 'live'}
                >
                  <option value="low">Low — 1.4s interval</option>
                  <option value="medium">Medium — 0.8s interval</option>
                  <option value="high">High — 0.35s interval</option>
                </Select>
                <p className="mt-1.5 text-[10px] text-muted">
                  Live capture is rate-limited server-side to protect the host.
                </p>
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Network interface" hint={mode === 'simulation' ? 'Used only when live capture is selected.' : undefined}>
                <Select
                  value={interfaceName}
                  onChange={(event) => setInterfaceName(event.target.value)}
                  disabled={mode !== 'live' || !interfaceOptions.length}
                >
                  {interfaceOptions.length === 0 ? <option value="">No interfaces discovered</option> : null}
                  {interfaceOptions.map((item) => (
                    <option key={item.name} value={item.name}>
                      {item.description || item.name}
                      {item.ipv4 ? ` — ${item.ipv4}` : ''}
                      {item.is_loopback ? ' (loopback)' : ''}
                    </option>
                  ))}
                </Select>
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-[10px] text-muted">
                    {interfaceOptions.length} interface{interfaceOptions.length === 1 ? '' : 's'} discovered
                  </span>
                  <button
                    type="button"
                    onClick={interfaces.refresh}
                    className="inline-flex items-center gap-1 text-[10px] text-accent hover:underline"
                  >
                    <RefreshCw className="h-2.5 w-2.5" /> Refresh
                  </button>
                </div>
              </Field>
              <Field label="Simulation scenario" hint="A scenario guides synthetic traffic generation.">
                <Select
                  value={scenario}
                  onChange={(event) => setScenario(event.target.value)}
                  disabled={mode === 'live'}
                >
                  {SIMULATION_SCENARIOS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            {mode === 'live' ? (
              <>
                <div className="rounded-xl border border-warning/20 bg-warning/[0.05] p-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#FFD08A]">
                    <AlertTriangle className="h-3.5 w-3.5" /> Authorization required
                  </p>
                  <p className="mt-1 text-[10px] leading-relaxed text-muted">
                    Only capture traffic on networks you own or have explicit written permission to
                    monitor. CyberXecure stores headers and metadata only — never payloads, credentials or
                    tokens.
                  </p>
                  <div className="mt-2.5">
                    <Checkbox
                      checked={authorized}
                      onChange={setAuthorized}
                      disabled={!canWrite}
                      label="I confirm I am authorized to capture traffic on the selected interface."
                    />
                  </div>
                </div>
                {!liveSupported ? (
                  <div className="flex items-start gap-2 rounded-xl border border-critical/25 bg-critical/[0.06] px-3 py-2.5 text-[11px] text-[#FF9AAB]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span className="leading-relaxed">
                      Live capture is not available in this environment: {captureBackend}. Starting a live
                      session will return an error rather than simulated data. Use simulation mode, or install
                      Npcap and restart the backend with administrator privileges.
                    </span>
                  </div>
                ) : null}
              </>
            ) : (
              <div className="flex items-start gap-2 rounded-xl border border-purple/25 bg-purple/[0.06] px-3 py-2.5 text-[11px] text-[#C4B0FF]">
                <FlaskConical className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="leading-relaxed">
                  Simulation mode uses clearly labelled synthetic metadata. No real packets are sent and no
                  target is contacted. All generated records carry <code className="font-mono">source_mode=simulation</code>.
                </span>
              </div>
            )}

            {actionError ? (
              <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical/[0.07] px-3 py-2 text-[11px] text-[#FF9AAB]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="leading-relaxed">{actionError}</span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 border-t border-line/50 pt-3">
              <Button
                variant="primary"
                icon={Play}
                loading={starting}
                disabled={!canWrite || current?.running}
                onClick={start}
              >
                Start {mode === 'live' ? 'live capture' : 'simulation'}
              </Button>
              {current?.running ? (
                <Button variant="danger" icon={Square} loading={stopping} onClick={stop}>
                  Stop
                </Button>
              ) : null}
              <span className="ml-auto text-[10px] text-muted">
                Backend guard: {captureBackend}
              </span>
            </div>

            {!canWrite ? (
              <p className="text-[10px] leading-relaxed text-muted/70">
                Your Viewer role can inspect monitoring data but cannot start or stop capture. Ask an
                administrator to assign the Security Analyst role for operational access.
              </p>
            ) : null}
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel className="p-4">
            <SectionHeader
              title="Realtime feed"
              subtitle="Authenticated WebSocket events (latest 12)"
              action={
                <button
                  type="button"
                  onClick={clearPackets}
                  className="text-[10px] text-muted transition hover:text-ink"
                >
                  Clear
                </button>
              }
            />
            <div className="mt-2.5 max-h-[300px] space-y-1 overflow-y-auto pr-1">
              {realtimePackets.length === 0 ? (
                <EmptyState
                  compact
                  icon={Waves}
                  title="Waiting for realtime packets"
                  description="Events appear here instantly when capture or simulation is running."
                />
              ) : (
                realtimePackets.slice(0, 12).map((packet) => (
                  <div
                    key={`${packet.event_id}-${packet.id}`}
                    className="flex items-center gap-2 rounded-lg border border-line/40 bg-base/30 px-2 py-1.5"
                  >
                    <ProtocolBadge protocol={packet.protocol} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-[10px] text-ink/85">
                        {packet.source_ip}
                        {packet.destination_port ? `:${packet.source_port ?? ''}` : ''}
                        <span className="px-1 text-muted/50">→</span>
                        {packet.destination_ip}
                        {packet.destination_port ? `:${packet.destination_port}` : ''}
                      </p>
                      <p className="text-[9px] text-muted/70">
                        {formatBytes(packet.packet_size)} · {formatTime(packet.timestamp)}
                      </p>
                    </div>
                    <SourceBadge source={packet.source_mode} compact className="px-1 py-0 text-[8px]" />
                  </div>
                ))
              )}
            </div>
          </Panel>

          <Panel className="p-4">
            <SectionHeader title="Host capabilities" subtitle="Detected at runtime" />
            <dl className="mt-3 space-y-2.5 text-[11px]">
              <div className="flex items-center justify-between">
                <dt className="text-muted">Npcap provider</dt>
                <dd className={npcapAvailable ? 'text-success' : 'text-[#FFC95C]'}>
                  {npcapAvailable ? 'Detected' : 'Not detected'}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Live capture</dt>
                <dd className={liveSupported ? 'text-success' : 'text-muted'}>{liveSupported ? 'Supported' : 'Unavailable'}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Backend</dt>
                <dd className="max-w-[170px] truncate font-mono text-[10px] text-ink/80">{captureBackend}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Session started</dt>
                <dd className="text-ink/80">{current?.started_at ? formatDateTime(current.started_at) : '—'}</dd>
              </div>
            </dl>
            <div className="mt-3 rounded-lg border border-line/60 bg-base/30 px-2.5 py-2 text-[10px] leading-relaxed text-muted">
              <span className="font-medium text-ink/85">Privacy:</span> captures only IP headers, ports,
              protocol, flags and size. Payload contents are discarded before storage.
            </div>
          </Panel>
        </div>
      </div>

      <Panel className="mt-4">
        <div className="flex flex-col gap-3 border-b border-line/60 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <SectionHeader title="Simulation drills" subtitle="Generate controlled synthetic activity to exercise detection rules" />
          <span className="rounded-md border border-purple/25 bg-purple/[0.07] px-2 py-1 text-[9px] font-medium uppercase tracking-[0.1em] text-purple">
            No packets transmitted
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2 xl:grid-cols-5">
          {SCENARIOS.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={!canWrite || bursting !== null}
              onClick={() => runBurst(item.id)}
              className="group rounded-xl border border-line/70 bg-base/30 p-3 text-left transition hover:border-purple/30 hover:bg-purple/[0.04] disabled:pointer-events-none disabled:opacity-50"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-elevated text-purple">
                  <FlaskConical className="h-3.5 w-3.5" />
                </span>
                {bursting === item.id ? <InlineLoading label="" /> : <Play className="h-3 w-3 text-muted/50 transition group-hover:text-purple" />}
              </div>
              <p className="mt-2 text-xs font-medium text-ink">{item.label}</p>
              <p className="mt-0.5 text-[10px] leading-snug text-muted">{item.description}</p>
            </button>
          ))}
        </div>
        {!canWrite ? (
          <p className="border-t border-line/50 px-4 py-2.5 text-[10px] text-muted">
            Simulation controls require the Security Analyst role.
          </p>
        ) : null}
      </Panel>

      <Panel className="mt-4">
        <div className="flex flex-col gap-3 border-b border-line/60 px-4 py-3.5 xl:flex-row xl:items-center xl:justify-between">
          <SectionHeader title="Packet metadata" subtitle="Stored records with permanent live/simulation labelling" />
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl options={SOURCE_OPTIONS} value={source} onChange={setSource} size="sm" />
            <Select value={protocol} onChange={(event) => setProtocol(event.target.value)} className="h-8 w-28 text-xs">
              <option value="">All protocols</option>
              {['TCP', 'UDP', 'DNS', 'HTTP', 'HTTPS', 'ICMP', 'IP'].map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </Select>
            <SearchInput value={search} onChange={setSearch} placeholder="IP or info…" className="w-full sm:w-52" />
            <IconButton label="Refresh packets" icon={RefreshCw} onClick={packets.refresh} />
          </div>
        </div>

        {packets.loading && !packets.data ? (
          <TableSkeleton rows={8} columns={7} />
        ) : packets.error ? (
          <ErrorState message={packets.error} onRetry={packets.refresh} compact />
        ) : packets.data?.items.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="data-table min-w-[1080px]">
                <thead>
                  <tr>
                    <th>Observed</th>
                    <th>Source</th>
                    <th>Destination</th>
                    <th>Protocol</th>
                    <th>Size</th>
                    <th>Direction</th>
                    <th>Flags / info</th>
                    <th>Mode</th>
                  </tr>
                </thead>
                <tbody>
                  {packets.data.items.map((packet) => (
                    <tr key={packet.event_id}>
                      <td className="whitespace-nowrap">
                        <span className="block text-[11px] text-ink/85">{formatTime(packet.timestamp)}</span>
                        <span className="text-[9px] text-muted/60">{relativeTime(packet.timestamp)}</span>
                      </td>
                      <td>
                        <IPAddress value={packet.source_ip} />
                        <span className="ml-1 font-mono text-[10px] text-muted">{packet.source_port ?? ''}</span>
                      </td>
                      <td>
                        <IPAddress value={packet.destination_ip} />
                        <span className="ml-1 font-mono text-[10px] text-muted">{packet.destination_port ?? ''}</span>
                      </td>
                      <td><ProtocolBadge protocol={packet.protocol} /></td>
                      <td className="whitespace-nowrap font-mono text-[11px] text-muted">{formatBytes(packet.packet_size)}</td>
                      <td>
                        <span
                          className={cn(
                            'text-[10px] capitalize',
                            packet.direction === 'inbound'
                              ? 'text-success'
                              : packet.direction === 'outbound'
                                ? 'text-[#5CC8FF]'
                                : 'text-muted',
                          )}
                        >
                          {packet.direction}
                        </span>
                      </td>
                      <td className="max-w-[240px]">
                        <span className="block truncate text-[10px] text-muted" title={packet.info ?? ''}>
                          {packet.tcp_flags ? <span className="mr-1 font-mono text-ink/70">[{packet.tcp_flags}]</span> : null}
                          {packet.info ?? '—'}
                        </span>
                      </td>
                      <td><SourceBadge source={packet.source_mode} compact /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination total={packets.data.total} limit={packets.data.limit} offset={packets.data.offset} onChange={setOffset} />
          </>
        ) : (
          <EmptyState
            icon={Activity}
            title="No packet metadata matches"
            description={
              source === 'live'
                ? 'No live packets have been captured with this filter. Confirm Npcap is installed and capture is authorized.'
                : 'Start monitoring or generate a simulation burst to populate the packet table.'
            }
            action={
              <Button size="sm" variant="secondary" icon={Search} onClick={() => { setSource('all'); setProtocol(''); setSearch('') }}>
                Reset filters
              </Button>
            }
          />
        )}
      </Panel>

      <DataNotice className="mt-4">
        Live capture requires explicit authorization and Npcap on Windows. When live capture is unavailable,
        CyberXecure reports the condition and never substitutes fabricated traffic. Simulation events are
        synthetic metadata for rule testing and are always labelled as such.
      </DataNotice>
    </div>
  )
}
