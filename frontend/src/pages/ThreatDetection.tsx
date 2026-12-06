import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  FlaskConical,
  ListFilter,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react'
import {
  Button,
  DataNotice,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Modal,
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
import { ChartCard, CountAreaChart, DonutChart, BarList, ChartLegend } from '../components/charts/charts'
import {
  CategoryChip,
  IPAddress,
  ProtocolBadge,
  RiskBadge,
  SeverityBadge,
  SourceBadge,
  ThreatStatusBadge,
} from '../components/ui/badges'
import { useApi, useDebounced } from '../hooks/useApi'
import { useSourceFilter } from '../hooks/useSourceFilter'
import { api } from '../lib/api'
import { SEVERITY_META, SEVERITY_ORDER } from '../lib/constants'
import {
  cn,
  formatConfidence,
  formatDateTime,
  formatNumber,
  parseDate,
  titleCase,
} from '../lib/utils'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import type { Severity, SourceFilter, Threat, ThreatStatus } from '../types/api'

const SOURCE_OPTIONS: Array<{ value: SourceFilter; label: string }> = [
  { value: 'all', label: 'All sources' },
  { value: 'live', label: 'Live' },
  { value: 'simulation', label: 'Simulation' },
]

const THREAT_STATUSES: ThreatStatus[] = [
  'open',
  'investigating',
  'acknowledged',
  'resolved',
  'false_positive',
]

const STATUS_ACTIONS: Array<{ status: ThreatStatus; label: string; icon: typeof CheckCircle2; variant: 'secondary' | 'success' | 'ghost' }> = [
  { status: 'investigating', label: 'Investigate', icon: Search, variant: 'secondary' },
  { status: 'acknowledged', label: 'Acknowledge', icon: CheckCircle2, variant: 'secondary' },
  { status: 'resolved', label: 'Resolve', icon: CheckCircle2, variant: 'success' },
  { status: 'false_positive', label: 'False positive', icon: XCircle, variant: 'ghost' },
]

export function ThreatDetectionPage() {
  const toast = useToast()
  const { canWrite } = useAuth()
  const { source, setSource } = useSourceFilter()
  const [searchParams, setSearchParams] = useSearchParams()
  const threatId = searchParams.get('threat')

  const [search, setSearch] = useState('')
  const [severity, setSeverity] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [days, setDays] = useState(7)
  const [offset, setOffset] = useState(0)
  const [simulating, setSimulating] = useState(false)
  const [savingStatus, setSavingStatus] = useState(false)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiResult, setAiResult] = useState<{ mode: string; analysis: string; provider: string | null; disclaimer: string } | null>(null)
  const debouncedSearch = useDebounced(search, 400)

  const stats = useApi(`threats:stats:${source}:${days}`, () => api.threatStats(source, days), {
    pollMs: 30000,
  })
  const list = useApi(
    `threats:list:${source}:${severity}:${status}:${category}:${debouncedSearch}:${offset}`,
    () =>
      api.threats({
        source,
        severity: (severity || undefined) as Severity | undefined,
        status: (status || undefined) as ThreatStatus | undefined,
        category: category || undefined,
        search: debouncedSearch || undefined,
        limit: 25,
        offset,
      }),
    { pollMs: 20000 },
  )
  const detail = useApi(
    `threat:detail:${threatId ?? 'none'}`,
    () => api.threat(threatId as string),
    { enabled: Boolean(threatId) },
  )

  useEffect(() => {
    setOffset(0)
  }, [source, severity, status, category, debouncedSearch])

  useEffect(() => {
    setAiResult(null)
  }, [threatId])

  const closeDetail = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('threat')
    setSearchParams(next, { replace: true })
  }

  const openDetail = (id: string) => {
    const next = new URLSearchParams(searchParams)
    next.set('threat', id)
    setSearchParams(next)
  }

  const refreshAll = () => {
    stats.refresh()
    list.refresh()
    if (threatId) detail.refresh()
  }

  const runSimulation = async () => {
    setSimulating(true)
    try {
      const result = await api.simulate('port_scan')
      toast.success('Simulation burst generated', `${result.new_indicators} indicator(s) created from synthetic metadata.`)
      refreshAll()
    } catch (error) {
      toast.error('Simulation failed', error instanceof Error ? error.message : undefined)
    } finally {
      setSimulating(false)
    }
  }

  const updateStatus = async (nextStatus: ThreatStatus) => {
    if (!threatId) return
    setSavingStatus(true)
    try {
      const updated = await api.updateThreat(threatId, nextStatus)
      toast.success('Indicator updated', `Status changed to ${titleCase(updated.status)}.`)
      detail.setData(updated)
      refreshAll()
    } catch (error) {
      toast.error('Could not update indicator', error instanceof Error ? error.message : undefined)
    } finally {
      setSavingStatus(false)
    }
  }

  const analyze = async () => {
    if (!threatId) return
    setAiLoading(true)
    setAiResult(null)
    try {
      const result = await api.analyzeThreat(threatId)
      setAiResult(result)
    } catch (error) {
      toast.error('Analysis unavailable', error instanceof Error ? error.message : undefined)
    } finally {
      setAiLoading(false)
    }
  }

  const severityData = stats.data
    ? SEVERITY_ORDER.map((item) => ({
        name: SEVERITY_META[item].label,
        value: stats.data!.severity[item] ?? 0,
      }))
    : []
  const severityTotal = severityData.reduce((sum, item) => sum + item.value, 0)
  const timeline = (stats.data?.timeline ?? []).map((point) => ({ ...point, date: point.date }))
  const categoryOptions = useMemo(
    () => (stats.data?.categories ?? []).map((item) => item.name),
    [stats.data],
  )

  const activeFilters = Boolean(search || severity || status || category)
  const selected = detail.data
  const threat = selected ?? (threatId ? list.data?.items.find((item) => item.id === threatId) : undefined)

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Detection engineering"
        title="Threat detection"
        description="Rule-based indicators with evidence, confidence and analyst guidance. A high score raises priority; it does not confirm a compromise."
        icon={ShieldAlert}
        actions={
          <>
            <SegmentedControl options={SOURCE_OPTIONS} value={source} onChange={setSource} />
            <IconButton label="Refresh indicators" icon={RefreshCw} onClick={refreshAll} />
            {canWrite ? (
              <Button variant="outline" icon={FlaskConical} loading={simulating} onClick={runSimulation}>
                Simulation burst
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label={`Indicators · ${days}d`}
          value={stats.data ? formatNumber(stats.data.total) : '—'}
          icon={ShieldAlert}
          tone="purple"
          hint="Rule detections in the selected window"
          loading={stats.loading && !stats.data}
        />
        <StatCard
          label="Critical + high"
          value={stats.data ? formatNumber((stats.data.severity.critical ?? 0) + (stats.data.severity.high ?? 0)) : '—'}
          icon={Sparkles}
          tone="critical"
          hint="Requires priority triage"
          loading={stats.loading && !stats.data}
        />
        <StatCard
          label="Average confidence"
          value={stats.data ? formatConfidence(stats.data.average_confidence) : '—'}
          icon={BrainCircuit}
          tone="cyan"
          hint="Across indicators in range"
          loading={stats.loading && !stats.data}
        />
        <StatCard
          label="Open indicators"
          value={stats.data ? formatNumber(stats.data.statuses.open ?? 0) : '—'}
          icon={ListFilter}
          tone="warning"
          hint="Status still set to open"
          loading={stats.loading && !stats.data}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Indicator timeline"
          subtitle={`Detections per day over the last ${Math.min(days, 30)} days`}
          height={248}
          loading={stats.loading && !stats.data}
          empty={!timeline.length || timeline.every((point) => point.threats === 0)}
          emptyMessage="No indicators recorded in this period. Run a simulation drill or start monitoring."
          action={
            <Select
              value={String(days)}
              onChange={(event) => setDays(Number(event.target.value))}
              className="h-8 w-24 text-xs"
              aria-label="Statistics window"
            >
              <option value="7">7 days</option>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
            </Select>
          }
        >
          <div className="h-full px-2">
            <CountAreaChart
              data={timeline}
              dataKey="threats"
              color="#8B5CF6"
              height={204}
              name="Indicators"
              labelFormatter={(value) => {
                const date = parseDate(value)
                return date ? date.toLocaleDateString(undefined, { day: '2-digit', month: 'short' }) : value
              }}
            />
          </div>
        </ChartCard>

        <Panel className="p-4">
          <SectionHeader title="Severity mix" subtitle={`${days}-day distribution`} />
          {stats.loading && !stats.data ? (
            <div className="flex h-[210px] items-center justify-center">
              <div className="skeleton h-40 w-40 rounded-full" />
            </div>
          ) : severityTotal === 0 ? (
            <EmptyState compact icon={ShieldCheck} title="No severities to show" description="Indicators will populate this chart." />
          ) : (
            <>
              <DonutChart
                data={severityData}
                height={188}
                centerLabel="total"
                centerValue={formatNumber(severityTotal)}
                colors={SEVERITY_ORDER.map((item) => SEVERITY_META[item].hex)}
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
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel className="p-4 lg:col-span-1">
          <SectionHeader title="Top categories" subtitle="Rule categories by indicator count" />
          <div className="mt-3">
            <BarList
              items={(stats.data?.categories ?? []).map((item) => ({ name: item.name, value: item.value }))}
              color="#00D9FF"
              maxItems={6}
              emptyLabel="No categories recorded."
            />
          </div>
        </Panel>
        <Panel className="p-4 lg:col-span-2">
          <SectionHeader title="Top indicator sources" subtitle="Hosts generating the most rule signals" />
          <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            {(stats.data?.top_sources ?? []).length ? (
              stats.data!.top_sources.slice(0, 8).map((item, index) => (
                <div key={item.ip} className="flex items-center gap-2">
                  <span className="w-4 text-[10px] text-muted/60">{index + 1}</span>
                  <IPAddress value={item.ip} className="flex-1" />
                  <div className="flex w-24 items-center gap-2">
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-line/50">
                      <div
                        className="h-full rounded-full bg-purple"
                        style={{ width: `${(item.count / Math.max(1, stats.data!.top_sources[0].count)) * 100}%` }}
                      />
                    </div>
                    <span className="w-6 text-right font-mono text-[10px] text-muted">{item.count}</span>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-muted">No source hosts recorded.</p>
            )}
          </div>
          <div className="mt-3 border-t border-line/50 pt-3">
            <div className="flex flex-wrap gap-2">
              {stats.data?.protocols.slice(0, 5).map((item) => (
                <span key={item.name} className="inline-flex items-center gap-1.5 rounded-lg border border-line/70 bg-base/30 px-2 py-1 text-[10px] text-muted">
                  <ProtocolBadge protocol={item.name} /> {formatNumber(item.value)} packets
                </span>
              ))}
            </div>
          </div>
        </Panel>
      </div>

      <Panel className="mt-4">
        <div className="flex flex-col gap-3 border-b border-line/60 px-4 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionHeader
              title="Indicator register"
              subtitle={`${list.data?.total ?? 0} matching records · rule evidence available per indicator`}
            />
            {activeFilters ? (
              <Button
                variant="ghost"
                size="sm"
                icon={XCircle}
                onClick={() => {
                  setSearch('')
                  setSeverity('')
                  setStatus('')
                  setCategory('')
                }}
              >
                Clear filters
              </Button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={search} onChange={setSearch} placeholder="Search IP, category or reason…" className="w-full sm:w-64" />
            <Select value={severity} onChange={(event) => setSeverity(event.target.value)} className="h-9 w-32 text-xs">
              <option value="">All severities</option>
              {SEVERITY_ORDER.map((item) => (
                <option key={item} value={item}>{SEVERITY_META[item].label}</option>
              ))}
            </Select>
            <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-9 w-36 text-xs">
              <option value="">All statuses</option>
              {THREAT_STATUSES.map((item) => (
                <option key={item} value={item}>{titleCase(item)}</option>
              ))}
            </Select>
            <Select value={category} onChange={(event) => setCategory(event.target.value)} className="h-9 w-48 text-xs">
              <option value="">All categories</option>
              {categoryOptions.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </Select>
          </div>
        </div>

        {list.loading && !list.data ? (
          <TableSkeleton rows={8} columns={8} />
        ) : list.error ? (
          <ErrorState message={list.error} onRetry={list.refresh} compact />
        ) : list.data?.items.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="data-table min-w-[1120px]">
                <thead>
                  <tr>
                    <th>Observed</th>
                    <th>Category</th>
                    <th>Source</th>
                    <th>Destination</th>
                    <th>Severity</th>
                    <th>Confidence</th>
                    <th>Risk</th>
                    <th>Status</th>
                    <th>Mode</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((item) => (
                    <tr key={item.id} className="cursor-pointer" onClick={() => openDetail(item.id)}>
                      <td className="whitespace-nowrap">
                        <span className="block text-[11px] text-ink/85">{formatDateTime(item.timestamp)}</span>
                        <span className="font-mono text-[9px] text-muted/60">{item.rule_id}</span>
                      </td>
                      <td><CategoryChip category={item.category} /></td>
                      <td><IPAddress value={item.source_ip} /></td>
                      <td><IPAddress value={item.destination_ip} /></td>
                      <td><SeverityBadge severity={item.severity} /></td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <div className="h-1 w-10 overflow-hidden rounded-full bg-line/60">
                            <div className="h-full rounded-full bg-accent" style={{ width: `${item.confidence * 100}%` }} />
                          </div>
                          <span className="font-mono text-[10px] text-muted">{formatConfidence(item.confidence)}</span>
                        </div>
                      </td>
                      <td><RiskBadge score={item.risk_score} /></td>
                      <td><ThreatStatusBadge status={item.status} /></td>
                      <td><SourceBadge source={item.source_mode} compact /></td>
                      <td><ArrowRight className="h-3.5 w-3.5 text-muted/40" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination total={list.data.total} limit={list.data.limit} offset={list.data.offset} onChange={setOffset} />
          </>
        ) : (
          <EmptyState
            icon={ShieldAlert}
            title={activeFilters ? 'No indicators match these filters' : 'No threat indicators yet'}
            description={
              activeFilters
                ? 'Adjust the filters or clear the search to see all recorded indicators.'
                : 'Indicators appear when packet metadata crosses a configured detection threshold.'
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {activeFilters ? (
                  <Button size="sm" variant="secondary" onClick={() => { setSearch(''); setSeverity(''); setStatus(''); setCategory('') }}>
                    Clear filters
                  </Button>
                ) : null}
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

      <Modal
        open={Boolean(threatId)}
        onClose={closeDetail}
        title="Threat indicator"
        description={threat ? `${threat.category} · ${threat.rule_id}` : 'Loading indicator evidence…'}
        icon={ShieldAlert}
        size="lg"
        footer={
          threat ? (
            <>
              <span className="mr-auto text-[10px] text-muted">
                {canWrite ? 'Status updates are available to analysts.' : 'Read-only view'}
              </span>
              {canWrite ? (
                <div className="flex flex-wrap gap-2">
                  {STATUS_ACTIONS.map((action) => (
                    <Button
                      key={action.status}
                      size="sm"
                      variant={action.variant}
                      icon={action.icon}
                      loading={savingStatus}
                      disabled={threat.status === action.status}
                      onClick={() => updateStatus(action.status)}
                    >
                      {action.label}
                    </Button>
                  ))}
                </div>
              ) : (
                <Button size="sm" variant="secondary" onClick={closeDetail}>Close</Button>
              )}
            </>
          ) : null
        }
      >
        {detail.loading && !threat ? (
          <div className="space-y-3">
            <div className="skeleton h-6 w-48" />
            <div className="skeleton h-24 w-full" />
            <div className="skeleton h-24 w-full" />
          </div>
        ) : detail.error && !threat ? (
          <ErrorState message={detail.error} onRetry={detail.refresh} compact />
        ) : threat ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={threat.severity} />
              <ThreatStatusBadge status={threat.status} />
              <SourceBadge source={threat.source_mode} />
              <RiskBadge score={threat.risk_score} />
              <span className="rounded-md border border-line bg-elevated/60 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-muted">
                Not a confirmed attack
              </span>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-line/60 bg-base/25 p-3.5 sm:grid-cols-4">
              <Detail label="Source" value={<IPAddress value={threat.source_ip} />} />
              <Detail label="Destination" value={<IPAddress value={threat.destination_ip} />} />
              <Detail label="Protocol" value={<ProtocolBadge protocol={threat.protocol} />} />
              <Detail label="Observed" value={formatDateTime(threat.timestamp)} />
              <Detail label="Confidence" value={formatConfidence(threat.confidence)} />
              <Detail label="Risk score" value={`${threat.risk_score} / 100`} />
              <Detail label="Evidence events" value={formatNumber(threat.event_count)} />
              <Detail label="Rule" value={<span className="font-mono text-[10px]">{threat.rule_id}</span>} />
            </div>

            <div>
              <p className="eyebrow mb-1.5">Why this fired</p>
              <p className="rounded-xl border border-line/60 bg-base/25 p-3.5 text-xs leading-relaxed text-ink/85">
                {threat.reason}
              </p>
            </div>

            <div>
              <p className="eyebrow mb-1.5">Analyst recommendation</p>
              <p className="rounded-xl border border-accent/20 bg-accent/[0.04] p-3.5 text-xs leading-relaxed text-ink/85">
                {threat.recommendation}
              </p>
            </div>

            {threat.details ? (
              <div>
                <p className="eyebrow mb-1.5">Rule evidence</p>
                <div className="grid grid-cols-1 gap-2 rounded-xl border border-line/60 bg-base/25 p-3.5 sm:grid-cols-2">
                  {Object.entries(threat.details).map(([key, value]) => (
                    <div key={key}>
                      <p className="text-[9px] uppercase tracking-[0.12em] text-muted/70">{titleCase(key)}</p>
                      <p className="mt-0.5 break-words font-mono text-[11px] text-ink/85">
                        {Array.isArray(value)
                          ? value.slice(0, 20).join(', ') + (value.length > 20 ? ` +${value.length - 20}` : '')
                          : typeof value === 'object'
                            ? JSON.stringify(value)
                            : String(value)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                icon={BrainCircuit}
                loading={aiLoading}
                disabled={!canWrite}
                onClick={analyze}
              >
                Analyse with AI
              </Button>
              {threat.alert_id ? (
                <Link
                  to={`/alerts?alert=${threat.alert_id}`}
                  onClick={closeDetail}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-elevated/60 px-2.5 text-xs text-muted transition hover:border-accent/30 hover:text-ink"
                >
                  Related alert #{threat.alert_id} <ArrowRight className="h-3 w-3" />
                </Link>
              ) : null}
              {!canWrite ? (
                <span className="text-[10px] text-muted">AI analysis is an analyst action.</span>
              ) : null}
            </div>

            {aiResult ? (
              <div className="rounded-xl border border-purple/25 bg-purple/[0.05] p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-[#C4B0FF]">
                    <Sparkles className="h-3.5 w-3.5" /> Threat explanation
                  </p>
                  <span className="rounded border border-purple/30 bg-purple/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-[#C4B0FF]">
                    {aiResult.mode === 'local' ? 'Local heuristic' : aiResult.provider ?? 'AI provider'}
                  </span>
                </div>
                <div className="whitespace-pre-wrap text-[11px] leading-relaxed text-ink/80">{aiResult.analysis}</div>
                <p className="mt-2 border-t border-purple/15 pt-2 text-[9px] leading-relaxed text-muted/70">
                  {aiResult.disclaimer}
                </p>
              </div>
            ) : null}

            <div className="rounded-xl border border-line/60 bg-base/25 p-3 text-[10px] leading-relaxed text-muted">
              <span className="inline-flex items-center gap-1 font-medium text-ink/80">
                <ShieldCheck className="h-3 w-3 text-accent" /> Verification status:
              </span>{' '}
              {threat.is_verified
                ? 'Analyst verified.'
                : 'Unverified detection. Confirm with endpoint, authentication and network telemetry before declaring an incident.'}
            </div>
          </div>
        ) : null}
      </Modal>

      <DataNotice className="mt-4">
        Detection rules emit indicators, not verdicts. Confidence and risk scores are prioritisation aids.
        Validate context before escalating, and use the incident workflow to record your reasoning.
      </DataNotice>
    </div>
  )
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[9px] uppercase tracking-[0.12em] text-muted/70">{label}</p>
      <div className={cn('mt-1 truncate text-[11px] text-ink/90')}>{value}</div>
    </div>
  )
}
