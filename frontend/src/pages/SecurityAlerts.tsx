import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  ClipboardPlus,
  FileText,
  FlaskConical,
  MessageSquarePlus,
  RefreshCw,
  Search,
  ShieldCheck,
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
  TextArea,
  TextInput,
} from '../components/ui/primitives'
import {
  AlertStatusBadge,
  IPAddress,
  ProtocolBadge,
  RiskBadge,
  RoleBadge,
  SeverityBadge,
  SourceBadge,
} from '../components/ui/badges'
import { useApi, useDebounced } from '../hooks/useApi'
import { useSourceFilter } from '../hooks/useSourceFilter'
import { api } from '../lib/api'
import { ALERT_STATUS_META, SEVERITY_META, SEVERITY_ORDER } from '../lib/constants'
import {
  formatConfidence,
  formatDateTime,
  formatNumber,
  relativeTime,
  titleCase,
} from '../lib/utils'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import type { AlertStatus, Severity, SourceFilter } from '../types/api'

const SOURCE_OPTIONS: Array<{ value: SourceFilter; label: string }> = [
  { value: 'all', label: 'All sources' },
  { value: 'live', label: 'Live' },
  { value: 'simulation', label: 'Simulation' },
]

const STATUS_ORDER: AlertStatus[] = ['new', 'acknowledged', 'investigating', 'resolved', 'dismissed']

const STATUS_ACTIONS: Array<{ status: AlertStatus; label: string; icon: typeof CheckCircle2; variant: 'secondary' | 'success' | 'ghost' | 'danger' }> = [
  { status: 'acknowledged', label: 'Acknowledge', icon: ShieldCheck, variant: 'secondary' },
  { status: 'investigating', label: 'Investigate', icon: Search, variant: 'secondary' },
  { status: 'resolved', label: 'Resolve', icon: CheckCircle2, variant: 'success' },
  { status: 'dismissed', label: 'Dismiss', icon: XCircle, variant: 'ghost' },
]

export function SecurityAlertsPage() {
  const toast = useToast()
  const { canWrite } = useAuth()
  const { source, setSource } = useSourceFilter()
  const [searchParams, setSearchParams] = useSearchParams()
  const alertId = searchParams.get('alert')

  const [search, setSearch] = useState('')
  const [severity, setSeverity] = useState('')
  const [status, setStatus] = useState('')
  const [offset, setOffset] = useState(0)
  const [busyStatus, setBusyStatus] = useState(false)
  const [note, setNote] = useState('')
  const [savingNote, setSavingNote] = useState(false)
  const [simulating, setSimulating] = useState(false)
  const [incidentOpen, setIncidentOpen] = useState(false)
  const [incidentForm, setIncidentForm] = useState({ title: '', description: '', severity: 'high' as Severity })
  const [creatingIncident, setCreatingIncident] = useState(false)
  const debouncedSearch = useDebounced(search, 400)

  const stats = useApi(`alerts:stats:${source}`, () => api.alertStats(source), { pollMs: 25000 })
  const list = useApi(
    `alerts:list:${source}:${severity}:${status}:${debouncedSearch}:${offset}`,
    () =>
      api.alerts({
        source,
        severity: (severity || undefined) as Severity | undefined,
        status: status || undefined,
        search: debouncedSearch || undefined,
        limit: 25,
        offset,
      }),
    { pollMs: 15000 },
  )
  const detail = useApi(`alert:detail:${alertId ?? 'none'}`, () => api.alert(Number(alertId)), {
    enabled: Boolean(alertId),
    pollMs: alertId ? 20000 : 0,
  })

  useEffect(() => {
    setOffset(0)
  }, [source, severity, status, debouncedSearch])

  useEffect(() => {
    setNote('')
  }, [alertId])

  const closeDetail = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('alert')
    setSearchParams(next, { replace: true })
  }

  const openDetail = (id: number) => {
    const next = new URLSearchParams(searchParams)
    next.set('alert', String(id))
    setSearchParams(next)
  }

  const refreshAll = () => {
    stats.refresh()
    list.refresh()
    if (alertId) detail.refresh()
  }

  const setStatusFilter = (nextStatus: string) => {
    setStatus(nextStatus)
    setOffset(0)
  }

  const changeStatus = async (nextStatus: AlertStatus) => {
    if (!alertId) return
    setBusyStatus(true)
    try {
      const updated = await api.updateAlert(Number(alertId), nextStatus)
      detail.setData(updated)
      toast.success('Alert updated', `Status changed to ${ALERT_STATUS_META[nextStatus].label}.`)
      refreshAll()
    } catch (error) {
      toast.error('Could not update alert', error instanceof Error ? error.message : undefined)
    } finally {
      setBusyStatus(false)
    }
  }

  const addNote = async () => {
    if (!alertId || note.trim().length < 2) return
    setSavingNote(true)
    try {
      await api.addAlertNote(Number(alertId), note.trim())
      setNote('')
      toast.success('Note added', 'The note is attached to this alert and its audit trail.')
      detail.refresh()
      list.refresh()
    } catch (error) {
      toast.error('Could not add note', error instanceof Error ? error.message : undefined)
    } finally {
      setSavingNote(false)
    }
  }

  const runSimulation = async () => {
    setSimulating(true)
    try {
      const result = await api.simulate('port_scan')
      toast.success('Simulation burst generated', `${result.new_indicators} indicator(s) and matching alerts created.`)
      refreshAll()
    } catch (error) {
      toast.error('Simulation failed', error instanceof Error ? error.message : undefined)
    } finally {
      setSimulating(false)
    }
  }

  const openIncident = () => {
    if (!detail.data) return
    setIncidentForm({
      title: `Investigate ${detail.data.category} indicator from ${detail.data.source_ip}`,
      description: `Created from alert #${detail.data.id}. ${detail.data.description}`,
      severity: (detail.data.severity as Severity) ?? 'high',
    })
    setIncidentOpen(true)
  }

  const createIncident = async () => {
    if (!detail.data) return
    setCreatingIncident(true)
    try {
      const incident = await api.createIncident({
        title: incidentForm.title,
        description: incidentForm.description,
        severity: incidentForm.severity,
        alert_id: detail.data.id,
      })
      toast.success('Incident created', `Incident #${incident.id} is ready for response workflow.`)
      setIncidentOpen(false)
      detail.refresh()
      refreshAll()
    } catch (error) {
      toast.error('Could not create incident', error instanceof Error ? error.message : undefined)
    } finally {
      setCreatingIncident(false)
    }
  }

  const alert = detail.data
  const statuses = stats.data?.statuses ?? {}
  const activeFilters = Boolean(search || severity || status)

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Alert triage"
        title="Security alerts"
        description="Every rule detection creates an alert for triage, notes and escalation. Alerts inherit the source labelling of their underlying indicator."
        icon={BellRing}
        actions={
          <>
            <SegmentedControl options={SOURCE_OPTIONS} value={source} onChange={setSource} />
            <IconButton label="Refresh alerts" icon={RefreshCw} onClick={refreshAll} />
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
          label="New alerts"
          value={stats.data ? formatNumber(statuses.new ?? 0) : '—'}
          icon={BellRing}
          tone="accent"
          hint="Awaiting first triage"
          footer={
            <button type="button" onClick={() => setStatusFilter('new')} className="text-[10px] text-accent hover:underline">
              Filter new alerts
            </button>
          }
          loading={stats.loading && !stats.data}
        />
        <StatCard
          label="Investigating"
          value={stats.data ? formatNumber(statuses.investigating ?? 0) : '—'}
          icon={Search}
          tone="purple"
          hint="Active analyst review"
          footer={
            <button type="button" onClick={() => setStatusFilter('investigating')} className="text-[10px] text-accent hover:underline">
              Filter investigating
            </button>
          }
          loading={stats.loading && !stats.data}
        />
        <StatCard
          label="Resolved"
          value={stats.data ? formatNumber(statuses.resolved ?? 0) : '—'}
          icon={CheckCircle2}
          tone="success"
          hint="Closed after review"
          footer={
            <button type="button" onClick={() => setStatusFilter('resolved')} className="text-[10px] text-accent hover:underline">
              Filter resolved
            </button>
          }
          loading={stats.loading && !stats.data}
        />
        <StatCard
          label="High priority · 24h"
          value={stats.data ? formatNumber(stats.data.new_high_priority_24h) : '—'}
          icon={ShieldCheck}
          tone="critical"
          hint="New critical or high alerts"
          loading={stats.loading && !stats.data}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Panel>
          <div className="flex flex-col gap-3 border-b border-line/60 px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionHeader
                title="Alert queue"
                subtitle={`${list.data?.total ?? 0} alerts · ${source === 'all' ? 'all data sources' : source}`}
              />
              {activeFilters ? (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={XCircle}
                  onClick={() => {
                    setSearch('')
                    setSeverity('')
                    setStatus('')
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput value={search} onChange={setSearch} placeholder="Search alert, IP or category…" className="w-full sm:w-56" />
              <Select value={severity} onChange={(event) => setSeverity(event.target.value)} className="h-9 w-32 text-xs">
                <option value="">All severities</option>
                {SEVERITY_ORDER.map((item) => (
                  <option key={item} value={item}>{SEVERITY_META[item].label}</option>
                ))}
              </Select>
              <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-9 w-36 text-xs">
                <option value="">All statuses</option>
                {STATUS_ORDER.map((item) => (
                  <option key={item} value={item}>{ALERT_STATUS_META[item].label}</option>
                ))}
              </Select>
            </div>
          </div>

          {list.loading && !list.data ? (
            <TableSkeleton rows={8} columns={5} />
          ) : list.error ? (
            <ErrorState message={list.error} onRetry={list.refresh} compact />
          ) : list.data?.items.length ? (
            <>
              <div className="divide-y divide-line/40">
                {list.data.items.map((item) => {
                  const active = String(item.id) === alertId
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openDetail(item.id)}
                      className={
                        active
                          ? 'flex w-full items-start gap-3 border-l-2 border-accent bg-accent/[0.05] px-4 py-3 text-left'
                          : 'flex w-full items-start gap-3 border-l-2 border-transparent px-4 py-3 text-left transition hover:bg-elevated/40'
                      }
                    >
                      <span
                        className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                        style={{ background: SEVERITY_META[item.severity].hex }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-medium text-ink">{item.title}</span>
                          <SourceBadge source={item.source_mode} compact className="px-1 py-0 text-[8px]" />
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-[10px] text-muted">{item.description}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <SeverityBadge severity={item.severity} className="px-1.5 py-0 text-[8px]" />
                          <AlertStatusBadge status={item.status} className="px-1.5 py-0 text-[8px]" />
                          <span className="font-mono text-[9px] text-muted/80">{item.source_ip}</span>
                          <span className="text-[9px] text-muted/60">{relativeTime(item.created_at)}</span>
                          {item.incident_id ? (
                            <span className="rounded border border-purple/25 bg-purple/[0.07] px-1 py-0 text-[8px] uppercase tracking-[0.08em] text-purple">
                              Incident #{item.incident_id}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-muted/40" />
                    </button>
                  )
                })}
              </div>
              <Pagination total={list.data.total} limit={list.data.limit} offset={list.data.offset} onChange={setOffset} />
            </>
          ) : (
            <EmptyState
              icon={BellRing}
              title={activeFilters ? 'No alerts match these filters' : 'No security alerts recorded'}
              description={
                activeFilters
                  ? 'Try a different severity or status, or clear the filters.'
                  : 'Alerts are generated automatically from detection indicators. Run a simulation or start monitoring.'
              }
              action={
                activeFilters ? (
                  <Button size="sm" variant="secondary" onClick={() => { setSearch(''); setSeverity(''); setStatus('') }}>
                    Clear filters
                  </Button>
                ) : canWrite ? (
                  <Button size="sm" variant="outline" icon={FlaskConical} loading={simulating} onClick={runSimulation}>
                    Generate simulation
                  </Button>
                ) : undefined
              }
            />
          )}
        </Panel>

        <Panel className="flex min-h-[420px] flex-col p-4">
          <SectionHeader
            title="Selected alert"
            subtitle={alert ? `Alert #${alert.id}` : 'Choose an alert from the queue'}
            action={
              alert ? (
                <AlertStatusBadge status={alert.status} />
              ) : null
            }
          />
          {!alertId ? (
            <EmptyState
              compact
              icon={FileText}
              title="No alert selected"
              description="Select an alert to review evidence, add notes and move it through triage."
              action={
                list.data?.items[0] ? (
                  <Button size="sm" variant="secondary" onClick={() => openDetail(list.data!.items[0].id)}>
                    Open newest alert
                  </Button>
                ) : undefined
              }
            />
          ) : detail.loading && !alert ? (
            <div className="mt-4 space-y-3">
              <div className="skeleton h-5 w-40" />
              <div className="skeleton h-20 w-full" />
              <div className="skeleton h-32 w-full" />
            </div>
          ) : detail.error && !alert ? (
            <ErrorState message={detail.error} onRetry={detail.refresh} compact />
          ) : alert ? (
            <div className="mt-3 flex min-h-0 flex-1 flex-col">
              <div className="flex flex-wrap items-center gap-1.5">
                <SeverityBadge severity={alert.severity} />
                <SourceBadge source={alert.source_mode} />
                <span className="rounded border border-line bg-elevated/60 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-muted">
                  {alert.category}
                </span>
              </div>
              <h3 className="mt-2.5 font-display text-sm font-semibold leading-snug text-ink">{alert.title}</h3>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{alert.description}</p>

              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl border border-line/60 bg-base/25 p-3 text-[10px]">
                <div>
                  <p className="text-[8px] uppercase tracking-[0.12em] text-muted/70">Source</p>
                  <IPAddress value={alert.source_ip} />
                </div>
                <div>
                  <p className="text-[8px] uppercase tracking-[0.12em] text-muted/70">Destination</p>
                  <IPAddress value={alert.destination_ip} />
                </div>
                <div>
                  <p className="text-[8px] uppercase tracking-[0.12em] text-muted/70">Protocol</p>
                  <ProtocolBadge protocol={alert.protocol} />
                </div>
                <div>
                  <p className="text-[8px] uppercase tracking-[0.12em] text-muted/70">Created</p>
                  <p className="mt-0.5 text-ink/85">{formatDateTime(alert.created_at)}</p>
                </div>
                <div>
                  <p className="text-[8px] uppercase tracking-[0.12em] text-muted/70">Confidence</p>
                  <p className="mt-0.5 text-ink/85">{formatConfidence(alert.confidence)}</p>
                </div>
                <div>
                  <p className="text-[8px] uppercase tracking-[0.12em] text-muted/70">Risk</p>
                  <RiskBadge score={alert.risk_score ?? 0} />
                </div>
              </div>

              {canWrite ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {STATUS_ACTIONS.map((action) => (
                    <Button
                      key={action.status}
                      size="sm"
                      variant={action.variant}
                      icon={action.icon}
                      loading={busyStatus}
                      disabled={alert.status === action.status}
                      onClick={() => changeStatus(action.status)}
                    >
                      {action.label}
                    </Button>
                  ))}
                </div>
              ) : (
                <p className="mt-3 rounded-lg border border-line/60 bg-base/25 px-2.5 py-2 text-[10px] text-muted">
                  Viewer role: alert status changes and notes require an analyst account.
                </p>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {alert.incident_id ? (
                  <Link
                    to={`/incidents?incident=${alert.incident_id}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-purple/25 bg-purple/[0.07] px-2.5 text-[11px] text-[#C4B0FF] transition hover:bg-purple/15"
                  >
                    Incident #{alert.incident_id} <ArrowRight className="h-3 w-3" />
                  </Link>
                ) : canWrite ? (
                  <Button size="sm" variant="secondary" icon={ClipboardPlus} onClick={openIncident}>
                    Create incident
                  </Button>
                ) : null}
                {alert.confidence !== null ? (
                  <span className="inline-flex h-8 items-center rounded-lg border border-line/60 bg-base/25 px-2 text-[9px] text-muted">
                    Unverified indicator
                  </span>
                ) : null}
              </div>

              <div className="mt-4 border-t border-line/50 pt-3">
                <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                  <MessageSquarePlus className="h-3 w-3" /> Analyst notes ({alert.notes.length})
                </p>
                <div className="max-h-[180px] space-y-2 overflow-y-auto pr-1">
                  {alert.notes.length === 0 ? (
                    <p className="text-[10px] text-muted/70">No notes recorded yet.</p>
                  ) : (
                    alert.notes.map((alertNote) => (
                      <div key={alertNote.id} className="rounded-lg border border-line/50 bg-base/25 px-2.5 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[9px] text-ink/80">
                            <span className="flex h-4 w-4 items-center justify-center rounded bg-elevated text-[8px] text-accent">
                              {(alertNote.user_name ?? 'S').charAt(0).toUpperCase()}
                            </span>
                            {alertNote.user_name ?? 'System'}
                          </span>
                          <span className="text-[8px] text-muted/60">{relativeTime(alertNote.created_at)}</span>
                        </div>
                        <p className="mt-1 text-[10px] leading-relaxed text-muted">{alertNote.note}</p>
                      </div>
                    ))
                  )}
                </div>
                {canWrite ? (
                  <div className="mt-2">
                    <TextArea
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      rows={2}
                      placeholder="Record triage reasoning, validation steps or follow-up actions…"
                      className="text-xs"
                    />
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="text-[9px] text-muted/60">{note.trim().length}/4000 characters</span>
                      <Button
                        size="sm"
                        variant="primary"
                        icon={MessageSquarePlus}
                        loading={savingNote}
                        disabled={note.trim().length < 2}
                        onClick={addNote}
                      >
                        Add note
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </Panel>
      </div>

      <Modal
        open={incidentOpen}
        onClose={() => setIncidentOpen(false)}
        title="Create incident"
        description="Escalate this alert into the incident response workflow. The alert's source mode is carried over automatically."
        icon={ClipboardPlus}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setIncidentOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={creatingIncident} onClick={createIncident}>
              Create incident
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <Field label="Incident title" required>
            <TextInput
              value={incidentForm.title}
              onChange={(event) => setIncidentForm((current) => ({ ...current, title: event.target.value }))}
            />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Severity" required>
              <Select
                value={incidentForm.severity}
                onChange={(event) => setIncidentForm((current) => ({ ...current, severity: event.target.value as Severity }))}
              >
                {SEVERITY_ORDER.map((item) => (
                  <option key={item} value={item}>{SEVERITY_META[item].label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Linked alert">
              <TextInput value={alert ? `#${alert.id} · ${alert.category}` : ''} disabled />
            </Field>
          </div>
          <Field label="Description" required>
            <TextArea
              rows={4}
              value={incidentForm.description}
              onChange={(event) => setIncidentForm((current) => ({ ...current, description: event.target.value }))}
            />
          </Field>
          {alert ? (
            <div className="rounded-lg border border-line/60 bg-base/30 px-3 py-2 text-[10px] text-muted">
              Source mode: <SourceBadge source={alert.source_mode} compact className="ml-1 align-middle" /> · Source IP{' '}
              <span className="font-mono text-ink/80">{alert.source_ip}</span>
            </div>
          ) : null}
        </div>
      </Modal>

      <DataNotice className="mt-4">
        Alert status reflects analyst action, not attack confirmation. Notes and status changes form part of
        the local audit trail. Do not paste credentials, tokens or payload contents into notes.
      </DataNotice>
    </div>
  )
}
