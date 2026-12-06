import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CalendarRange,
  Gauge,
  Network,
  RefreshCw,
  Timer,
  TrafficCone,
  Waves,
} from 'lucide-react'
import {
  Button,
  DataNotice,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  PageHeader,
  Panel,
  SectionHeader,
  SegmentedControl,
  TableSkeleton,
} from '../components/ui/primitives'
import { ChartCard, DonutChart, TrafficAreaChart, BarList, ChartLegend } from '../components/charts/charts'
import { IPAddress, ProtocolBadge, SourceBadge } from '../components/ui/badges'
import { useApi } from '../hooks/useApi'
import { useSourceFilter } from '../hooks/useSourceFilter'
import { api } from '../lib/api'
import { CHART_COLORS, TRAFFIC_RANGES } from '../lib/constants'
import {
  cn,
  formatBps,
  formatBytes,
  formatDateTime,
  formatNumber,
  parseDate,
} from '../lib/utils'
import type { DistributionItem, SourceFilter } from '../types/api'

const SOURCE_OPTIONS: Array<{ value: SourceFilter; label: string }> = [
  { value: 'all', label: 'All sources' },
  { value: 'live', label: 'Live' },
  { value: 'simulation', label: 'Simulation' },
]

const PORT_SERVICES: Record<number, string> = {
  20: 'FTP data',
  21: 'FTP control',
  22: 'SSH',
  23: 'Telnet',
  25: 'SMTP',
  53: 'DNS',
  67: 'DHCP',
  80: 'HTTP',
  110: 'POP3',
  123: 'NTP',
  143: 'IMAP',
  443: 'HTTPS',
  445: 'SMB',
  3389: 'RDP',
  3306: 'MySQL',
  5432: 'PostgreSQL',
  5900: 'VNC',
  8080: 'HTTP alt',
}

function toLocalInput(date: Date): string {
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16)
}

export function TrafficAnalysisPage() {
  const { source, setSource } = useSourceFilter()
  const [minutes, setMinutes] = useState(60)
  const [customOpen, setCustomOpen] = useState(false)
  const [customRange, setCustomRange] = useState<{ start: string; end: string } | null>(null)
  const [startInput, setStartInput] = useState(() => toLocalInput(new Date(Date.now() - 3600_000)))
  const [endInput, setEndInput] = useState(() => toLocalInput(new Date()))
  const [rangeError, setRangeError] = useState<string | null>(null)

  const analysis = useApi(
    `traffic:${source}:${customRange ? `${customRange.start}:${customRange.end}` : minutes}`,
    () =>
      api.trafficAnalysis(
        customRange
          ? { source, start: customRange.start, end: customRange.end }
          : { source, minutes },
      ),
    { pollMs: customRange ? 0 : 20000 },
  )

  const data = analysis.data
  const empty = !data || data.total_packets === 0

  const applyCustom = () => {
    setRangeError(null)
    const start = new Date(startInput)
    const end = new Date(endInput)
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      setRangeError('Select a valid start and end time.')
      return
    }
    if (end <= start) {
      setRangeError('The end time must be after the start time.')
      return
    }
    if (end.getTime() - start.getTime() > 31 * 24 * 3600 * 1000) {
      setRangeError('Custom ranges are limited to 31 days.')
      return
    }
    setCustomRange({ start: start.toISOString(), end: end.toISOString() })
    setCustomOpen(false)
  }

  const clearCustom = () => {
    setCustomRange(null)
    setCustomOpen(false)
    setRangeError(null)
  }

  const protocolItems: DistributionItem[] = data?.protocols ?? []

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Network analytics"
        title="Traffic analysis"
        description="Explore packet and byte distributions across protocols, hosts, ports and flows. Every figure is computed from stored metadata on the backend."
        icon={Network}
        actions={
          <>
            <SegmentedControl options={SOURCE_OPTIONS} value={source} onChange={setSource} />
            <Button
              variant="secondary"
              size="md"
              icon={CalendarRange}
              onClick={() => setCustomOpen((open) => !open)}
            >
              Custom range
            </Button>
            <IconButton label="Refresh analysis" icon={RefreshCw} onClick={analysis.refresh} />
          </>
        }
      />

      <Panel className="mb-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Preset range</span>
            <SegmentedControl
              options={TRAFFIC_RANGES.map((range) => ({ value: String(range.minutes), label: range.label }))}
              value={String(minutes)}
              onChange={(value) => {
                setMinutes(Number(value))
                setCustomRange(null)
                setRangeError(null)
              }}
              size="sm"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Timer className="h-3 w-3" />
              {data ? `${formatDateTime(data.range.start)} → ${formatDateTime(data.range.end)}` : 'Loading range…'}
            </span>
            {data?.range.custom ? (
              <span className="rounded-md border border-accent/30 bg-accent/[0.08] px-1.5 py-0.5 text-[9px] uppercase tracking-[0.1em] text-accent">
                Custom
              </span>
            ) : null}
            {data ? (
              <SourceBadge source={source === 'all' ? 'live' : source} compact className={cn(source === 'all' && 'hidden')} />
            ) : null}
          </div>
        </div>

        {customOpen ? (
          <div className="mt-3 rounded-xl border border-line/70 bg-base/30 p-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-xl">
              <Field label="Start (local time)">
                <input
                  type="datetime-local"
                  value={startInput}
                  onChange={(event) => setStartInput(event.target.value)}
                  className="input"
                />
              </Field>
              <Field label="End (local time)">
                <input
                  type="datetime-local"
                  value={endInput}
                  onChange={(event) => setEndInput(event.target.value)}
                  className="input"
                />
              </Field>
            </div>
            {rangeError ? <p className="mt-2 text-[11px] text-[#FF8A9C]">{rangeError}</p> : null}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button size="sm" variant="primary" onClick={applyCustom}>
                Apply range
              </Button>
              <Button size="sm" variant="ghost" onClick={clearCustom}>
                Reset to preset
              </Button>
              <span className="text-[10px] text-muted">Maximum custom window: 31 days.</span>
            </div>
          </div>
        ) : null}

        {customRange ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-accent/20 bg-accent/[0.04] px-3 py-2 text-[11px] text-accent">
            Custom range active
            <button type="button" onClick={clearCustom} className="font-medium underline decoration-accent/40 hover:decoration-accent">
              Return to preset
            </button>
          </div>
        ) : null}
      </Panel>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <TrafficStat
          label="Packets observed"
          value={data ? formatNumber(data.total_packets) : '—'}
          hint={data ? `${formatDateTime(data.range.start)}` : undefined}
          icon={Waves}
          loading={analysis.loading && !data}
        />
        <TrafficStat
          label="Data transferred"
          value={data ? formatBytes(data.total_bytes) : '—'}
          hint={data ? `${formatNumber(data.top_flows.length)} top flows sampled` : undefined}
          icon={TrafficCone}
          loading={analysis.loading && !data}
        />
        <TrafficStat
          label="Average throughput"
          value={data ? formatBps(data.average_bandwidth_bps) : '—'}
          hint="Bytes converted to bits per second"
          icon={Gauge}
          loading={analysis.loading && !data}
        />
        <TrafficStat
          label="Ingress / egress"
          value={data ? `${formatBytes(data.inbound_bytes)} / ${formatBytes(data.outbound_bytes)}` : '—'}
          hint="Observed in the selected window"
          icon={ArrowDownToLine}
          loading={analysis.loading && !data}
        />
      </div>

      {analysis.error && !data ? (
        <Panel className="mt-4">
          <ErrorState message={analysis.error} onRetry={analysis.refresh} />
        </Panel>
      ) : (
        <>
          <ChartCard
            className="mt-4"
            title="Bandwidth timeline"
            subtitle={`Aggregated in one-minute buckets · ${data?.range.custom ? 'custom range' : `${minutes} minutes`}`}
            height={300}
            loading={analysis.loading && !data}
            empty={empty}
            emptyMessage="No packet metadata in this range. Change the time window, switch source mode, or start monitoring."
          >
            <div className="flex h-full flex-col">
              <div className="min-h-0 flex-1">
                <TrafficAreaChart series={data?.series ?? []} height={260} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-1">
                <ChartLegend
                  items={[
                    { name: 'Inbound', color: '#00D9FF', value: data ? formatBytes(data.inbound_bytes) : undefined },
                    { name: 'Outbound', color: '#8B5CF6', value: data ? formatBytes(data.outbound_bytes) : undefined },
                  ]}
                />
                <span className="flex items-center gap-1 text-[10px] text-muted">
                  <ArrowDownToLine className="h-3 w-3 text-cyan" />
                  <ArrowUpFromLine className="h-3 w-3 text-purple" />
                  {data ? `${data.series.length} one-minute buckets` : ''}
                </span>
              </div>
            </div>
          </ChartCard>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Panel className="p-4">
              <SectionHeader title="Protocol distribution" subtitle="Packet counts by observed protocol" />
              {empty ? (
                <EmptyState compact title="No protocol data" description="Protocol breakdown requires observed packets." />
              ) : (
                <>
                  <DonutChart
                    data={protocolItems}
                    height={190}
                    centerLabel="packets"
                    centerValue={formatNumber(data?.total_packets ?? 0)}
                    innerRadius={52}
                    outerRadius={76}
                  />
                  <ChartLegend
                    className="mt-1 justify-center"
                    items={protocolItems.slice(0, 5).map((item, index) => ({
                      name: item.name,
                      color: CHART_COLORS[index % CHART_COLORS.length],
                      value: formatNumber(item.value),
                    }))}
                  />
                </>
              )}
            </Panel>

            <Panel className="p-4">
              <SectionHeader title="Top source hosts" subtitle="Senders by packet count" />
              <div className="mt-3">
                <BarList
                  items={(data?.top_sources ?? []).map((item) => ({ name: item.ip, value: item.packets }))}
                  color="#00D9FF"
                  emptyLabel="No source hosts recorded in this range."
                  maxItems={7}
                  valueFormatter={(value) => `${formatNumber(value)} pkt`}
                />
              </div>
            </Panel>

            <Panel className="p-4">
              <SectionHeader title="Top destinations" subtitle="Receivers by packet count" />
              <div className="mt-3">
                <BarList
                  items={(data?.top_destinations ?? []).map((item) => ({ name: item.ip, value: item.packets }))}
                  color="#8B5CF6"
                  emptyLabel="No destination hosts recorded in this range."
                  maxItems={7}
                  valueFormatter={(value) => `${formatNumber(value)} pkt`}
                />
              </div>
            </Panel>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Panel>
              <div className="border-b border-line/60 px-4 py-3.5">
                <SectionHeader title="Busiest destination ports" subtitle="Grouped by port and protocol" />
              </div>
              {analysis.loading && !data ? (
                <TableSkeleton rows={6} columns={4} />
              ) : data?.top_ports.length ? (
                <div className="overflow-x-auto">
                  <table className="data-table min-w-[420px]">
                    <thead>
                      <tr>
                        <th>Port</th>
                        <th>Likely service</th>
                        <th>Protocol</th>
                        <th className="text-right">Packets</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.top_ports.map((port) => (
                        <tr key={`${port.port}-${port.protocol}`}>
                          <td className="font-mono text-xs text-ink/90">{port.port}</td>
                          <td className="text-[11px] text-muted">{PORT_SERVICES[port.port] ?? 'Unassigned / custom'}</td>
                          <td><ProtocolBadge protocol={port.protocol} /></td>
                          <td className="text-right font-mono text-[11px] text-ink/85">{formatNumber(port.packets)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState compact title="No port observations" description="Ports are recorded for TCP and UDP metadata." />
              )}
            </Panel>

            <Panel>
              <div className="border-b border-line/60 px-4 py-3.5">
                <SectionHeader title="Top flows" subtitle="Source to destination conversations by packet count" />
              </div>
              {analysis.loading && !data ? (
                <TableSkeleton rows={6} columns={4} />
              ) : data?.top_flows.length ? (
                <div className="overflow-x-auto">
                  <table className="data-table min-w-[520px]">
                    <thead>
                      <tr>
                        <th>Source</th>
                        <th>Destination</th>
                        <th>Protocol</th>
                        <th className="text-right">Packets</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.top_flows.map((flow, index) => (
                        <tr key={`${flow.source_ip}-${flow.destination_ip}-${flow.destination_port}-${index}`}>
                          <td><IPAddress value={flow.source_ip} /></td>
                          <td>
                            <IPAddress value={flow.destination_ip} />
                            {flow.destination_port ? (
                              <span className="ml-1 font-mono text-[10px] text-muted">:{flow.destination_port}</span>
                            ) : null}
                          </td>
                          <td><ProtocolBadge protocol={flow.protocol} /></td>
                          <td className="text-right font-mono text-[11px] text-ink/85">{formatNumber(flow.packets)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState compact title="No flows recorded" description="Flow aggregation needs at least one packet in range." />
              )}
            </Panel>
          </div>

          <Panel className="mt-4 p-4">
            <SectionHeader
              title="Source and destination detail"
              subtitle="Byte volume alongside packet counts"
              action={
                <Link to="/analytics" className="text-[10px] font-medium text-accent hover:underline">
                  Build report
                </Link>
              }
            />
            <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Top sources</p>
                {data?.top_sources.length ? (
                  <div className="divide-y divide-line/40 rounded-xl border border-line/60">
                    {data.top_sources.map((item) => (
                      <div key={item.ip} className="flex items-center justify-between gap-3 px-3 py-2">
                        <IPAddress value={item.ip} />
                        <span className="text-[10px] text-muted">
                          {formatNumber(item.packets)} pkt · <span className="text-ink/75">{formatBytes(item.bytes)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted">No source hosts in range.</p>
                )}
              </div>
              <div>
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Top destinations</p>
                {data?.top_destinations.length ? (
                  <div className="divide-y divide-line/40 rounded-xl border border-line/60">
                    {data.top_destinations.map((item) => (
                      <div key={item.ip} className="flex items-center justify-between gap-3 px-3 py-2">
                        <IPAddress value={item.ip} />
                        <span className="text-[10px] text-muted">
                          {formatNumber(item.packets)} pkt · <span className="text-ink/75">{formatBytes(item.bytes)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted">No destination hosts in range.</p>
                )}
              </div>
            </div>
            <p className="mt-3 text-[10px] text-muted/60">
              Window: {data ? `${formatDateTime(data.range.start)} to ${formatDateTime(data.range.end)}` : '—'} · generated{' '}
              {data ? parseDate(data.generated_at)?.toLocaleTimeString() : '—'}
            </p>
          </Panel>
        </>
      )}

      <DataNotice className="mt-4">
        Traffic figures are byte and packet counts from stored metadata. CyberXecure does not inspect payload
        content, so protocol labels reflect header ports and protocol numbers, not application-level truth.
      </DataNotice>
    </div>
  )
}

function TrafficStat({
  label,
  value,
  hint,
  icon: Icon,
  loading,
}: {
  label: string
  value: string
  hint?: string
  icon: typeof Waves
  loading?: boolean
}) {
  return (
    <Panel className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="eyebrow">{label}</p>
          {loading ? (
            <div className="skeleton mt-2 h-7 w-28" />
          ) : (
            <p className="mt-1.5 truncate font-display text-xl font-semibold text-ink">{value}</p>
          )}
          {hint ? <p className="mt-1 truncate text-[10px] text-muted">{hint}</p> : null}
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated/60 text-accent">
          <Icon className="h-3.5 w-3.5" />
        </div>
      </div>
    </Panel>
  )
}
