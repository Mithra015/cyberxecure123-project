import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  BellRing,
  CircleDot,
  FlaskConical,
  Gauge,
  LayoutDashboard,
  Network,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react'
import { PageHeader, StatCard, Panel, SectionHeader, Button, IconButton, SegmentedControl, DataNotice, EmptyState, ErrorState, InlineLoading, ProgressBar } from '../components/ui/primitives'
import { ChartCard, TrafficAreaChart, DonutChart, ScoreGauge, BarList, ChartLegend } from '../components/charts/charts'
import { CategoryChip, IPAddress, ProtocolBadge, SeverityBadge, SourceBadge, StatusDot } from '../components/ui/badges'
import { useApi } from '../hooks/useApi'
import { useSourceFilter } from '../hooks/useSourceFilter'
import { useAuth } from '../contexts/AuthContext'
import { useRealtime } from '../contexts/RealtimeContext'
import { useToast } from '../contexts/ToastContext'
import { api } from '../lib/api'
import { SEVERITY_META, SEVERITY_ORDER } from '../lib/constants'
import {
  cn,
  formatBytes,
  formatCompact,
  formatNumber,
  formatPercent,
  formatTime,
  relativeTime,
  titleCase,
} from '../lib/utils'
import type { Severity, SourceFilter } from '../types/api'

const SOURCE_OPTIONS: Array<{ value: SourceFilter; label: string }> = [
  { value: 'all', label: 'All sources' },
  { value: 'live', label: 'Live capture' },
  { value: 'simulation', label: 'Simulation' },
]

export function OverviewPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const { canWrite } = useAuth()
  const { connected, stats } = useRealtime()
  const { source, setSource } = useSourceFilter()
  const [simulating, setSimulating] = useState(false)

  const summary = useApi(`overview:summary:${source}`, () => api.dashboardSummary(source), {
    pollMs: 20000,
  })
  const traffic = useApi(`overview:traffic:${source}`, () => api.dashboardTraffic(source, 60), {
    pollMs: 25000,
  })
  const threats = useApi(`overview:threats:${source}`, () => api.dashboardThreats(source, 1440), {
    pollMs: 25000,
  })

  const data = summary.data
  const severityData = threats.data
    ? SEVERITY_ORDER.map((severity) => ({
        name: SEVERITY_META[severity].label,
        value: threats.data!.severity[severity] ?? 0,
      }))
    : []
  const severityTotal = severityData.reduce((sum, item) => sum + item.value, 0)

  const refreshAll = () => {
    summary.refresh()
    traffic.refresh()
    threats.refresh()
  }

  const runSimulation = async () => {
    setSimulating(true)
    try {
      const result = await api.simulate('port_scan')
      toast.success(
        'Simulation burst generated',
        `${result.new_indicators} indicator${result.new_indicators === 1 ? '' : 's'} created from synthetic metadata.`,
      )
      refreshAll()
    } catch (error) {
      toast.error('Simulation failed', error instanceof Error ? error.message : 'Unexpected error')
    } finally {
      setSimulating(false)
    }
  }

  if (summary.error && !data) {
    return (
      <>
        <PageHeader
          eyebrow="Command center"
          title="Security overview"
          description="Aggregated posture across monitored networks."
          icon={LayoutDashboard}
        />
        <Panel>
          <ErrorState message={summary.error} onRetry={summary.refresh} />
        </Panel>
      </>
    )
  }

  const trend = data?.trend

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Command center"
        title="Security overview"
        description="A live posture view built entirely from stored packet metadata, rule indicators and alert records."
        icon={LayoutDashboard}
        actions={
          <>
            <SegmentedControl options={SOURCE_OPTIONS} value={source} onChange={setSource} />
            <IconButton label="Refresh dashboard" icon={RefreshCw} onClick={refreshAll} />
            <Button variant="primary" icon={Radio} onClick={() => navigate('/monitoring')}>
              Open monitoring
            </Button>
          </>
        }
      >
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line/70 bg-panel/60 px-2 py-0.5 text-muted">
            <StatusDot active={connected} /> {connected ? 'Realtime connected' : 'Realtime reconnecting'}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line/70 bg-panel/60 px-2 py-0.5 text-muted">
            <CircleDot className={cn('h-3 w-3', data?.monitoring.running ? 'text-accent' : 'text-muted/60')} />
            {data?.monitoring.running
              ? `${data.monitoring.mode === 'live' ? 'Live capture' : 'Simulation'} · ${formatNumber(data.monitoring.packets_captured)} events`
              : 'Monitoring idle'}
          </span>
          {stats ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line/70 bg-panel/60 px-2 py-0.5 font-mono text-muted">
              last 60s: {formatNumber(stats.packets)} pkt · {formatBytes(stats.bytes)} · {stats.threats} indicators
            </span>
          ) : null}
          {data ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line/70 bg-panel/60 px-2 py-0.5 text-muted">
              Updated {formatTime(data.generated_at)}
            </span>
          ) : null}
        </div>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Packet metadata"
          value={data ? formatCompact(data.total_packets) : '—'}
          icon={Network}
          tone="cyan"
          hint={data ? `${formatNumber(data.total_connections)} connection records` : 'Loading totals…'}
          trend={trend ? { value: trend.packets.change_percent } : null}
          loading={summary.loading && !data}
        />
        <StatCard
          label="Threat indicators"
          value={data ? formatNumber(data.threats_detected) : '—'}
          icon={ShieldAlert}
          tone="purple"
          hint={data ? `${formatNumber(data.blocked_connections)} blocked connection records` : 'Rule-based signals'}
          trend={trend ? { value: trend.threats.change_percent } : null}
          loading={summary.loading && !data}
        />
        <StatCard
          label="Critical alerts"
          value={data ? formatNumber(data.critical_alerts) : '—'}
          icon={BellRing}
          tone="critical"
          hint="Open critical-severity alerts"
          trend={trend ? { value: trend.alerts.change_percent } : null}
          loading={summary.loading && !data}
        />
        <StatCard
          label="Security score"
          value={data?.security_score !== null && data?.security_score !== undefined ? `${data.security_score}` : '—'}
          icon={Gauge}
          tone={data?.security_score && data.security_score >= 75 ? 'success' : data?.security_score && data.security_score >= 50 ? 'warning' : 'critical'}
          hint={
            data?.security_score_available
              ? 'Derived from indicator and alert severity'
              : 'Requires observed activity'
          }
          footer={
            <div className="flex items-center justify-between text-[10px] text-muted">
              <span>Posture index</span>
              <span className="font-mono text-ink/80">
                {data?.security_score !== null && data?.security_score !== undefined ? `${data.security_score} / 100` : 'not available'}
              </span>
            </div>
          }
          loading={summary.loading && !data}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Traffic volume"
          subtitle="Inbound and outbound metadata over the last 60 minutes"
          height={278}
          loading={traffic.loading && !traffic.data}
          empty={!traffic.data || traffic.data.series.every((point) => point.total_bytes === 0)}
          emptyMessage="No traffic metadata in the last hour. Start monitoring, run a simulation, or widen your source filter."
          action={
            <div className="text-right">
              <p className="font-mono text-sm font-semibold text-ink">
                {traffic.data ? formatBytes(traffic.data.total_bytes) : '—'}
              </p>
              <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Total transferred</p>
            </div>
          }
        >
          <div className="h-full px-2">
            <TrafficAreaChart series={traffic.data?.series ?? []} height={244} />
            <div className="mt-1 flex items-center justify-between px-2 text-[10px] text-muted">
              <ChartLegend
                items={[
                  { name: 'Inbound', color: '#00D9FF', value: traffic.data ? formatBytes(traffic.data.inbound_bytes) : undefined },
                  { name: 'Outbound', color: '#8B5CF6', value: traffic.data ? formatBytes(traffic.data.outbound_bytes) : undefined },
                ]}
              />
              <span className="font-mono">
                {traffic.data ? `${formatBytes(traffic.data.average_bandwidth_bps / 8)}/s avg` : ''}
              </span>
            </div>
          </div>
        </ChartCard>

        <Panel className="flex min-h-[340px] flex-col p-4">
          <SectionHeader
            title="Security posture"
            subtitle="Threat indicators in the last 24 hours"
            action={
              <Link to="/threats" className="text-[10px] font-medium text-accent hover:underline">
                Details
              </Link>
            }
          />
          <div className="flex flex-1 flex-col items-center justify-center gap-1 py-2">
            <ScoreGauge score={data?.security_score ?? null} label={data?.security_score_available ? 'Composite posture score' : 'Awaiting observable activity'} />
            <p className="max-w-[240px] text-center text-[10px] leading-relaxed text-muted/80">
              {data?.security_score_calculation ?? 'The score appears once indicators and alerts exist.'}
            </p>
          </div>
          <div className="border-t border-line/50 pt-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Critical</p>
                <p className="mt-1 font-display text-lg font-semibold text-[#FF6B81]">
                  {threats.data ? formatNumber(threats.data.severity.critical ?? 0) : '—'}
                </p>
              </div>
              <div>
                <p className="text-[9px] uppercase tracking-[0.12em] text-muted">High</p>
                <p className="mt-1 font-display text-lg font-semibold text-[#FF9A62]">
                  {threats.data ? formatNumber(threats.data.severity.high ?? 0) : '—'}
                </p>
              </div>
            </div>
            <ProgressBar
              className="mt-3"
              tone={severityTotal === 0 ? 'success' : 'warning'}
              value={severityTotal === 0 ? 100 : Math.min(100, ((threats.data?.severity.critical ?? 0) / severityTotal) * 100)}
            />
          </div>
        </Panel>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel className="xl:col-span-2">
          <div className="flex items-start justify-between gap-3 border-b border-line/60 px-4 py-3.5">
            <SectionHeader
              title="Recent indicators"
              subtitle="Newest rule detections, labelled by data source"
            />
            <Link to="/threats" className="flex items-center gap-1 text-[10px] font-medium text-accent hover:underline">
              All indicators <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {threats.loading && !threats.data ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 5 }).map((_, index) => (
                <div key={index} className="skeleton h-10 w-full" />
              ))}
            </div>
          ) : threats.error ? (
            <ErrorState message={threats.error} onRetry={threats.refresh} compact />
          ) : threats.data?.recent_events.length ? (
            <div className="overflow-x-auto">
              <table className="data-table min-w-[760px]">
                <thead>
                  <tr>
                    <th>Observed</th>
                    <th>Indicator</th>
                    <th>Source</th>
                    <th>Destination</th>
                    <th>Severity</th>
                    <th>Risk</th>
                    <th>Mode</th>
                  </tr>
                </thead>
                <tbody>
                  {threats.data.recent_events.slice(0, 8).map((event) => (
                    <tr
                      key={event.id}
                      className="cursor-pointer"
                      onClick={() => navigate(`/threats?threat=${event.id}`)}
                    >
                      <td className="whitespace-nowrap text-[11px] text-muted">
                        <span className="block text-ink/80">{formatTime(event.timestamp)}</span>
                        <span className="text-[9px] text-muted/60">{relativeTime(event.timestamp)}</span>
                      </td>
                      <td>
                        <div className="flex flex-col gap-0.5">
                          <span className="text-xs text-ink/90">{titleCase(event.event_type)}</span>
                          <span className="text-[9px] text-muted">{event.alert_id ? `Alert #${event.alert_id}` : 'Indicator only'}</span>
                        </div>
                      </td>
                      <td><IPAddress value={event.source_ip} /></td>
                      <td><IPAddress value={event.destination_ip} /></td>
                      <td><SeverityBadge severity={event.severity} /></td>
                      <td><span className="font-mono text-[11px] text-ink/80">{event.risk_score}</span></td>
                      <td><SourceBadge source={event.source_mode} compact /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={ShieldAlert}
              title="No threat indicators yet"
              description="Indicators appear when rule thresholds are crossed by live or simulated packet metadata."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button size="sm" variant="secondary" icon={Radio} onClick={() => navigate('/monitoring')}>
                    Configure monitoring
                  </Button>
                  {canWrite ? (
                    <Button size="sm" variant="outline" icon={FlaskConical} loading={simulating} onClick={runSimulation}>
                      Generate simulation
                    </Button>
                  ) : null}
                </div>
              }
            />
          )}
        </Panel>

        <div className="space-y-4">
          <Panel className="p-4">
            <SectionHeader
              title="Monitoring state"
              subtitle="Capture health and realtime availability"
              action={<StatusDot active={Boolean(data?.monitoring.running)} label={data?.monitoring.running ? 'Running' : 'Idle'} />}
            />
            <div className="mt-3 space-y-2.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-muted">Mode</span>
                <span className="text-ink/85">
                  {data?.monitoring.running
                    ? data.monitoring.mode === 'live'
                      ? 'Live capture'
                      : 'Simulation'
                    : 'Stopped'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Interface</span>
                <span className="max-w-[150px] truncate font-mono text-ink/80">
                  {data?.monitoring.interface ?? '—'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Events captured</span>
                <span className="font-mono text-ink/80">
                  {data ? formatNumber(data.monitoring.packets_captured) : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Capture backend</span>
                <span className="max-w-[170px] truncate text-right text-ink/80">
                  {data?.monitoring.capture_backend ?? '—'}
                </span>
              </div>
            </div>

            {data && !data.monitoring.live_supported ? (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-warning/20 bg-warning/[0.06] px-2.5 py-2 text-[10px] leading-relaxed text-[#FFD08A]">
                <TriangleAlert className="mt-0.5 h-3 w-3 shrink-0" />
                <span>
                  Live capture is unavailable on this host. Npcap/WinPcap was not detected, so the platform
                  will use simulation mode only.
                </span>
              </div>
            ) : null}

            {data?.monitoring.last_error ? (
              <p className="mt-2 rounded-lg border border-critical/20 bg-critical/[0.06] px-2.5 py-2 text-[10px] text-[#FF9AAB]">
                {data.monitoring.last_error}
              </p>
            ) : null}

            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button size="sm" variant="secondary" icon={Radio} onClick={() => navigate('/monitoring')}>
                Monitor
              </Button>
              {canWrite ? (
                <Button size="sm" variant="outline" icon={FlaskConical} loading={simulating} onClick={runSimulation}>
                  Simulate
                </Button>
              ) : (
                <Button size="sm" variant="ghost" icon={ShieldCheck} disabled>
                  Read only
                </Button>
              )}
            </div>
            <p className="mt-2 text-[9px] leading-relaxed text-muted/60">
              Simulation generates synthetic metadata only. No packets are transmitted and no host is targeted.
            </p>
          </Panel>

          <Panel className="p-4">
            <SectionHeader
              title="Severity mix"
              subtitle="Indicators in the last 24 hours"
              action={
                <Link to="/threats" className="text-[10px] text-accent hover:underline">
                  Review
                </Link>
              }
            />
            {threats.loading && !threats.data ? (
              <div className="flex h-[180px] items-center justify-center">
                <InlineLoading />
              </div>
            ) : severityTotal === 0 ? (
              <EmptyState compact icon={ShieldCheck} title="No indicators in range" description="Severity distribution will appear after detections." />
            ) : (
              <>
                <DonutChart
                  data={severityData}
                  height={168}
                  centerLabel="indicators"
                  centerValue={formatNumber(severityTotal)}
                  colors={SEVERITY_ORDER.map((severity) => SEVERITY_META[severity].hex)}
                  innerRadius={48}
                  outerRadius={70}
                />
                <ChartLegend
                  className="mt-1 justify-center"
                  items={severityData.map((item, index) => ({
                    name: item.name,
                    color: SEVERITY_META[SEVERITY_ORDER[index]].hex,
                    value: item.value,
                  }))}
                />
              </>
            )}
          </Panel>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel className="p-4">
          <SectionHeader title="Top indicator sources" subtitle="Source hosts by indicator count (24h)" />
          <div className="mt-3">
            <BarList
              items={(threats.data?.top_sources ?? []).map((item) => ({ name: item.ip, value: item.count }))}
              color="#8B5CF6"
              emptyLabel="No source hosts with indicators."
              maxItems={6}
            />
          </div>
        </Panel>
        <Panel className="p-4">
          <SectionHeader title="Observed categories" subtitle="Rule categories triggered (24h)" />
          <div className="mt-3">
            <BarList
              items={(threats.data?.categories ?? []).map((item) => ({ name: item.name, value: item.value }))}
              color="#00D9FF"
              emptyLabel="No indicator categories recorded."
              maxItems={6}
            />
          </div>
        </Panel>
      </div>

      <DataNotice className="mt-4">
        Overview values are aggregated from the local database. Use the source filter to separate live
        metadata from simulation drills. Threat indicators are explainable signals for analyst review, not
        evidence that an attack succeeded.
      </DataNotice>
    </div>
  )
}
