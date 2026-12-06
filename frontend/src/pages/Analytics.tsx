import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart3,
  CalendarClock,
  Download,
  FileSpreadsheet,
  FileText,
  Network,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Siren,
  TriangleAlert,
  Users,
} from 'lucide-react'
import {
  Button,
  DataNotice,
  EmptyState,
  ErrorState,
  IconButton,
  PageHeader,
  Panel,
  SectionHeader,
  SegmentedControl,
  StatCard,
  TableSkeleton,
} from '../components/ui/primitives'
import { BarList, ChartLegend, DonutChart, ProtocolBarChart } from '../components/charts/charts'
import { IPAddress, SeverityBadge, SourceBadge } from '../components/ui/badges'
import { useApi } from '../hooks/useApi'
import { useSourceFilter } from '../hooks/useSourceFilter'
import { api, downloadReport } from '../lib/api'
import { REPORT_RANGES, SEVERITY_META, SEVERITY_ORDER } from '../lib/constants'
import {
  errorMessage,
  formatBytes,
  formatConfidence,
  formatDateTime,
  formatNumber,
} from '../lib/utils'
import { useToast } from '../contexts/ToastContext'
import type { SourceFilter } from '../types/api'

const SOURCE_OPTIONS: Array<{ value: SourceFilter; label: string }> = [
  { value: 'all', label: 'All sources' },
  { value: 'live', label: 'Live' },
  { value: 'simulation', label: 'Simulation' },
]

const ALERT_STATUS_LABELS: Record<string, string> = {
  new: 'New',
  acknowledged: 'Acknowledged',
  investigating: 'Investigating',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
}

const INCIDENT_STATUS_LABELS: Record<string, string> = {
  new: 'New',
  investigating: 'Investigating',
  contained: 'Contained',
  resolved: 'Resolved',
}

export function AnalyticsPage() {
  const toast = useToast()
  const { source, setSource } = useSourceFilter()
  const [minutes, setMinutes] = useState(1440)
  const [downloading, setDownloading] = useState<'csv' | 'pdf' | null>(null)

  const report = useApi(`reports:${minutes}:${source}`, () => api.reportSummary(minutes, source), {
    pollMs: 60000,
  })

  const data = report.data
  const severityData = data
    ? SEVERITY_ORDER.map((severity) => ({
        name: SEVERITY_META[severity].label,
        value: data.severity[severity] ?? 0,
      }))
    : []
  const severityTotal = severityData.reduce((sum, item) => sum + item.value, 0)

  const exportReport = async (format: 'csv' | 'pdf') => {
    setDownloading(format)
    try {
      await downloadReport(format, minutes, source)
      toast.success(
        `${format.toUpperCase()} report downloaded`,
        'The file was generated from the local CyberXecure database for the selected window.',
      )
    } catch (error) {
      toast.error('Report export failed', errorMessage(error))
    } finally {
      setDownloading(null)
    }
  }

  const rangeLabel =
    REPORT_RANGES.find((range) => range.minutes === minutes)?.label ?? `Last ${minutes} minutes`

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Reporting & insight"
        title="Analytics & reports"
        description="Aggregate security activity over a selected window and export an auditable summary. All figures are computed server-side from stored metadata, indicators, alerts and incidents."
        icon={BarChart3}
        actions={
          <>
            <SegmentedControl options={SOURCE_OPTIONS} value={source} onChange={setSource} />
            <IconButton label="Refresh report summary" icon={RefreshCw} onClick={report.refresh} />
            <Button
              variant="secondary"
              icon={FileSpreadsheet}
              loading={downloading === 'csv'}
              disabled={downloading !== null}
              onClick={() => exportReport('csv')}
            >
              Export CSV
            </Button>
            <Button
              variant="primary"
              icon={FileText}
              loading={downloading === 'pdf'}
              disabled={downloading !== null}
              onClick={() => exportReport('pdf')}
            >
              Export PDF
            </Button>
          </>
        }
      />

      <Panel className="mb-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
              Reporting window
            </span>
            <SegmentedControl
              options={REPORT_RANGES.map((range) => ({
                value: String(range.minutes),
                label: range.label,
              }))}
              value={String(minutes)}
              onChange={(value) => setMinutes(Number(value))}
              size="sm"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="h-3 w-3" />
              {data
                ? `${formatDateTime(data.period.start)} → ${formatDateTime(data.period.end)}`
                : 'Loading reporting window…'}
            </span>
            {data ? (
              <span className="rounded-md border border-line bg-elevated/60 px-1.5 py-0.5 uppercase tracking-[0.1em]">
                {data.source_label}
              </span>
            ) : null}
          </div>
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-muted/70">
          {rangeLabel}. Exports include the same aggregate statistics shown on this page, plus a data
          provenance notice. Reports never contain packet payloads or credentials.
        </p>
      </Panel>

      {report.error && !data ? (
        <Panel>
          <ErrorState message={report.error} onRetry={report.refresh} />
        </Panel>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard
              label="Packets observed"
              value={data ? formatNumber(data.statistics.packets) : '—'}
              icon={Network}
              tone="cyan"
              hint={data ? `${formatBytes(data.statistics.bytes)} transferred` : 'Metadata only'}
              loading={report.loading && !data}
            />
            <StatCard
              label="Threat indicators"
              value={data ? formatNumber(data.statistics.threats) : '—'}
              icon={ShieldAlert}
              tone="purple"
              hint={data ? `${formatNumber(data.statistics.alerts)} alerts raised` : 'Rule-based signals'}
              loading={report.loading && !data}
            />
            <StatCard
              label="Incidents"
              value={data ? formatNumber(data.statistics.incidents) : '—'}
              icon={Siren}
              tone="warning"
              hint="Response records created in window"
              loading={report.loading && !data}
            />
            <StatCard
              label="Traffic records"
              value={data ? formatNumber(data.statistics.traffic_records) : '—'}
              icon={BarChart3}
              tone="accent"
              hint="Distinct stored flow observations"
              loading={report.loading && !data}
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Panel className="p-4">
              <SectionHeader title="Severity distribution" subtitle={`Indicators · ${rangeLabel.toLowerCase()}`} />
              {report.loading && !data ? (
                <div className="flex h-[212px] items-center justify-center">
                  <div className="skeleton h-40 w-40 rounded-full" />
                </div>
              ) : severityTotal === 0 ? (
                <EmptyState
                  compact
                  icon={ShieldCheck}
                  title="No indicators in this window"
                  description="Run a simulation or extend the reporting range."
                />
              ) : (
                <>
                  <DonutChart
                    data={severityData}
                    height={196}
                    centerLabel="indicators"
                    centerValue={formatNumber(severityTotal)}
                    colors={SEVERITY_ORDER.map((severity) => SEVERITY_META[severity].hex)}
                    innerRadius={52}
                    outerRadius={76}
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

            <Panel className="p-4">
              <SectionHeader title="Top indicator categories" subtitle="Rules triggered in window" />
              <div className="mt-3">
                <BarList
                  items={data?.categories ?? []}
                  color="#8B5CF6"
                  maxItems={6}
                  emptyLabel="No indicator categories recorded in this window."
                />
              </div>
            </Panel>

            <Panel className="p-4">
              <SectionHeader title="Top source addresses" subtitle="By indicator count" />
              <div className="mt-3">
                {data?.top_source_ips.length ? (
                  <div className="space-y-2">
                    {data.top_source_ips.slice(0, 7).map((item, index) => (
                      <div key={item.ip} className="flex items-center gap-2">
                        <span className="w-4 text-[10px] text-muted/60">{index + 1}</span>
                        <IPAddress value={item.ip} className="flex-1" />
                        <span className="font-mono text-[10px] text-muted">
                          {formatNumber(item.count)} ind.
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="px-1 py-6 text-center text-xs text-muted">
                    No source indicators in this window.
                  </p>
                )}
              </div>
            </Panel>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel className="p-4">
              <SectionHeader title="Protocol mix" subtitle="Observed packet protocols" />
              {data?.protocols.length ? (
                <div className="mt-3">
                  <ProtocolBarChart data={data.protocols.slice(0, 8)} height={220} />
                </div>
              ) : (
                <EmptyState
                  compact
                  title="No protocols recorded"
                  description="Protocol distribution requires packet metadata in the window."
                />
              )}
            </Panel>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Panel className="p-4">
                <SectionHeader title="Alert pipeline" subtitle="Recorded alert states" />
                <div className="mt-3 space-y-2">
                  {data && Object.keys(data.alert_statuses).length ? (
                    Object.entries(data.alert_statuses).map(([status, count]) => (
                      <div
                        key={status}
                        className="flex items-center justify-between gap-2 rounded-lg border border-line/50 bg-base/25 px-2.5 py-1.5"
                      >
                        <span className="text-[11px] text-muted">
                          {ALERT_STATUS_LABELS[status] ?? status}
                        </span>
                        <span className="font-mono text-[11px] text-ink/85">{formatNumber(count)}</span>
                      </div>
                    ))
                  ) : (
                    <p className="py-6 text-center text-xs text-muted">No alerts in window.</p>
                  )}
                </div>
              </Panel>

              <Panel className="p-4">
                <SectionHeader title="Incident pipeline" subtitle="Response case states" />
                <div className="mt-3 space-y-2">
                  {data && Object.keys(data.incident_statuses).length ? (
                    Object.entries(data.incident_statuses).map(([status, count]) => (
                      <div
                        key={status}
                        className="flex items-center justify-between gap-2 rounded-lg border border-line/50 bg-base/25 px-2.5 py-1.5"
                      >
                        <span className="text-[11px] text-muted">
                          {INCIDENT_STATUS_LABELS[status] ?? status}
                        </span>
                        <span className="font-mono text-[11px] text-ink/85">{formatNumber(count)}</span>
                      </div>
                    ))
                  ) : (
                    <p className="py-6 text-center text-xs text-muted">No incidents in window.</p>
                  )}
                </div>
              </Panel>
            </div>
          </div>

          <Panel className="mt-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line/60 px-4 py-3.5">
              <SectionHeader
                title="Recent indicators in report"
                subtitle="The most recent detections included in this export"
              />
              <Link
                to="/threats"
                className="text-[10px] font-medium text-accent hover:underline"
              >
                Open full register
              </Link>
            </div>
            {report.loading && !data ? (
              <TableSkeleton rows={6} columns={6} />
            ) : data?.recent_indicators.length ? (
              <div className="overflow-x-auto">
                <table className="data-table min-w-[860px]">
                  <thead>
                    <tr>
                      <th>Observed</th>
                      <th>Category</th>
                      <th>Source</th>
                      <th>Destination</th>
                      <th>Severity</th>
                      <th>Confidence</th>
                      <th>Mode</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent_indicators.map((indicator, index) => (
                      <tr key={`${indicator.timestamp}-${index}`}>
                        <td className="whitespace-nowrap text-[11px] text-muted">
                          {formatDateTime(indicator.timestamp)}
                        </td>
                        <td className="text-[11px] text-ink/85">{indicator.category}</td>
                        <td><IPAddress value={indicator.source_ip} /></td>
                        <td><IPAddress value={indicator.destination_ip} /></td>
                        <td><SeverityBadge severity={indicator.severity} /></td>
                        <td className="font-mono text-[11px] text-muted">
                          {formatConfidence(indicator.confidence)}
                        </td>
                        <td><SourceBadge source={indicator.source_mode} compact /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                compact
                icon={ShieldAlert}
                title="No indicators in this reporting window"
                description="Widen the window or generate simulated activity to test the reporting pipeline."
              />
            )}
          </Panel>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Panel className="p-4 lg:col-span-2">
              <SectionHeader title="Report provenance" subtitle="What this report contains" />
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-line/60 bg-base/25 p-3">
                  <p className="text-[9px] uppercase tracking-[0.12em] text-muted/70">Organisation</p>
                  <p className="mt-1 text-[11px] text-ink/85">{data?.organization ?? '—'}</p>
                </div>
                <div className="rounded-xl border border-line/60 bg-base/25 p-3">
                  <p className="text-[9px] uppercase tracking-[0.12em] text-muted/70">Generated</p>
                  <p className="mt-1 text-[11px] text-ink/85">
                    {data ? formatDateTime(data.generated_at) : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-line/60 bg-base/25 p-3">
                  <p className="text-[9px] uppercase tracking-[0.12em] text-muted/70">Source filter</p>
                  <p className="mt-1 text-[11px] text-ink/85">{data?.source_label ?? '—'}</p>
                </div>
                <div className="rounded-xl border border-line/60 bg-base/25 p-3">
                  <p className="text-[9px] uppercase tracking-[0.12em] text-muted/70">Window</p>
                  <p className="mt-1 text-[11px] text-ink/85">{data?.period.label ?? '—'}</p>
                </div>
              </div>
              <p className="mt-3 rounded-lg border border-line/60 bg-base/25 px-3 py-2 text-[10px] leading-relaxed text-muted">
                {data?.data_notice ??
                  'Reports are generated from local metadata. Indicators are not confirmed attacks.'}
              </p>
            </Panel>

            <Panel className="flex flex-col p-4">
              <SectionHeader title="Export" subtitle="Download the selected window" />
              <div className="mt-3 flex flex-1 flex-col gap-2">
                <button
                  type="button"
                  disabled={downloading !== null}
                  onClick={() => exportReport('pdf')}
                  className="flex items-start gap-3 rounded-xl border border-line/70 bg-base/30 p-3 text-left transition hover:border-accent/30 hover:bg-accent/[0.04] disabled:opacity-60"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-critical/25 bg-critical/[0.08] text-[#FF8A9C]">
                    <FileText className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium text-ink">PDF summary</span>
                    <span className="mt-0.5 block text-[10px] leading-relaxed text-muted">
                      Formatted report with charts data tables and provenance notice.
                    </span>
                  </span>
                  <Download className="mt-1 h-3.5 w-3.5 text-muted/50" />
                </button>
                <button
                  type="button"
                  disabled={downloading !== null}
                  onClick={() => exportReport('csv')}
                  className="flex items-start gap-3 rounded-xl border border-line/70 bg-base/30 p-3 text-left transition hover:border-accent/30 hover:bg-accent/[0.04] disabled:opacity-60"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-success/25 bg-success/[0.08] text-success">
                    <FileSpreadsheet className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium text-ink">CSV dataset</span>
                    <span className="mt-0.5 block text-[10px] leading-relaxed text-muted">
                      Machine-readable statistics for spreadsheet analysis.
                    </span>
                  </span>
                  <Download className="mt-1 h-3.5 w-3.5 text-muted/50" />
                </button>
                <div className="mt-auto rounded-lg border border-line/60 bg-base/25 px-2.5 py-2 text-[10px] leading-relaxed text-muted">
                  <span className="inline-flex items-center gap-1 font-medium text-ink/80">
                    <Users className="h-3 w-3 text-accent" /> Read-only access:
                  </span>{' '}
                  all roles can download reports. Exports are written to your browser, not to the server.
                </div>
              </div>
            </Panel>
          </div>
        </>
      )}

      <DataNotice className="mt-4">
        <span className="inline-flex items-start gap-1.5">
          <TriangleAlert className="mt-0.5 h-3 w-3 shrink-0 text-warning" />
          Reports summarise local observations. Use them for documentation and review; they do not prove
          that an attack occurred or succeeded.
        </span>
      </DataNotice>
    </div>
  )
}
