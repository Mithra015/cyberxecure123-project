import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  CircleDot,
  ClipboardList,
  ClipboardPlus,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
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
  Panel,
  SearchInput,
  SectionHeader,
  Select,
  StatCard,
  TextArea,
  TextInput,
} from '../components/ui/primitives'
import {
  IncidentStatusBadge,
  IPAddress,
  SeverityBadge,
  SourceBadge,
} from '../components/ui/badges'
import { useApi, useDebounced } from '../hooks/useApi'
import { api } from '../lib/api'
import { INCIDENT_STATUS_META, SEVERITY_META, SEVERITY_ORDER } from '../lib/constants'
import { cn, formatDateTime, formatNumber, relativeTime, titleCase } from '../lib/utils'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import type { Incident, IncidentStatus, Severity, SourceFilter } from '../types/api'

const SOURCE_OPTIONS = [
  { value: 'all', label: 'All sources' },
  { value: 'live', label: 'Live capture' },
  { value: 'simulation', label: 'Simulation' },
  { value: 'manual', label: 'Manual' },
]

const STATUS_COLUMNS: IncidentStatus[] = ['new', 'investigating', 'contained', 'resolved']

const NEXT_TRANSITIONS: Record<IncidentStatus, Array<{ status: IncidentStatus; label: string; variant: 'secondary' | 'success' | 'ghost' }>> = {
  new: [{ status: 'investigating', label: 'Start investigation', variant: 'secondary' }],
  investigating: [
    { status: 'contained', label: 'Mark contained', variant: 'secondary' },
    { status: 'resolved', label: 'Resolve', variant: 'success' },
  ],
  contained: [
    { status: 'resolved', label: 'Resolve', variant: 'success' },
    { status: 'investigating', label: 'Reopen investigation', variant: 'ghost' },
  ],
  resolved: [{ status: 'investigating', label: 'Reopen', variant: 'ghost' }],
}

export function IncidentManagementPage() {
  const toast = useToast()
  const { canWrite } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const incidentId = searchParams.get('incident')

  const [source, setSource] = useState<SourceFilter | 'manual'>('all')
  const [severity, setSeverity] = useState('')
  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [note, setNote] = useState('')
  const [form, setForm] = useState({
    title: '',
    description: '',
    severity: 'medium' as Severity,
    source_ip: '',
    assigned_to: '',
  })
  const debouncedSearch = useDebounced(search, 400)

  const list = useApi(
    `incidents:list:${source}:${severity}:${debouncedSearch}`,
    () =>
      api.incidents({
        source: source === 'all' ? 'all' : source,
        severity: (severity || undefined) as Severity | undefined,
        search: debouncedSearch || undefined,
        limit: 100,
      }),
    { pollMs: 25000 },
  )
  const all = useApi('incidents:all', () => api.incidents({ limit: 200 }), { pollMs: 30000 })
  const detail = useApi(
    `incident:detail:${incidentId ?? 'none'}`,
    () => api.incident(Number(incidentId)),
    { enabled: Boolean(incidentId), pollMs: 30000 },
  )
  const users = useApi('incidents:users', () => api.users(), { enabled: canWrite })

  useEffect(() => {
    setNote('')
  }, [incidentId])

  const closeDetail = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('incident')
    setSearchParams(next, { replace: true })
  }

  const openDetail = (id: number) => {
    const next = new URLSearchParams(searchParams)
    next.set('incident', String(id))
    setSearchParams(next)
  }

  const refreshAll = () => {
    list.refresh()
    all.refresh()
    if (incidentId) detail.refresh()
  }

  const counts = useMemo(() => {
    const items = all.data?.items ?? []
    const result: Record<IncidentStatus, number> = { new: 0, investigating: 0, contained: 0, resolved: 0 }
    items.forEach((incident) => {
      if (incident.status in result) result[incident.status as IncidentStatus] += 1
    })
    return result
  }, [all.data])

  const grouped = useMemo(() => {
    const map: Record<IncidentStatus, Incident[]> = {
      new: [],
      investigating: [],
      contained: [],
      resolved: [],
    }
    list.data?.items.forEach((incident) => {
      if (incident.status in map) map[incident.status as IncidentStatus].push(incident)
    })
    return map
  }, [list.data])

  const openCreate = () => {
    setForm({ title: '', description: '', severity: 'medium', source_ip: '', assigned_to: '' })
    setCreateOpen(true)
  }

  const createIncident = async () => {
    if (form.title.trim().length < 3) {
      toast.warning('Title required', 'Enter a descriptive incident title of at least 3 characters.')
      return
    }
    setCreating(true)
    try {
      const incident = await api.createIncident({
        title: form.title.trim(),
        description: form.description.trim(),
        severity: form.severity,
        source_ip: form.source_ip.trim() || null,
        assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
      })
      toast.success('Incident created', `Incident #${incident.id} has been added to the response board.`)
      setCreateOpen(false)
      refreshAll()
    } catch (error) {
      toast.error('Could not create incident', error instanceof Error ? error.message : undefined)
    } finally {
      setCreating(false)
    }
  }

  const transition = async (status: IncidentStatus) => {
    if (!incidentId) return
    setUpdating(true)
    try {
      const updated = await api.updateIncident(Number(incidentId), {
        status,
        note: note.trim() || undefined,
      })
      detail.setData(updated)
      setNote('')
      toast.success('Incident updated', `Status changed to ${INCIDENT_STATUS_META[status].label}.`)
      refreshAll()
    } catch (error) {
      toast.error('Transition rejected', error instanceof Error ? error.message : undefined)
    } finally {
      setUpdating(false)
    }
  }

  const updateField = async (body: { severity?: Severity; assigned_to?: number | null }) => {
    if (!incidentId) return
    setUpdating(true)
    try {
      const updated = await api.updateIncident(Number(incidentId), body)
      detail.setData(updated)
      toast.success('Incident updated')
      refreshAll()
    } catch (error) {
      toast.error('Could not update incident', error instanceof Error ? error.message : undefined)
    } finally {
      setUpdating(false)
    }
  }

  const addNote = async () => {
    if (!incidentId || note.trim().length < 2) return
    setUpdating(true)
    try {
      const updated = await api.updateIncident(Number(incidentId), { note: note.trim() })
      detail.setData(updated)
      setNote('')
      toast.success('Note added to incident activity')
      refreshAll()
    } catch (error) {
      toast.error('Could not add note', error instanceof Error ? error.message : undefined)
    } finally {
      setUpdating(false)
    }
  }

  const incident = detail.data
  const transitionOptions = incident ? NEXT_TRANSITIONS[incident.status as IncidentStatus] ?? [] : []

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Response workflow"
        title="Incident management"
        description="Move validated concerns through investigation, containment and resolution. Each transition is recorded in a local activity trail."
        icon={ClipboardList}
        actions={
          <>
            <Select
              value={source}
              onChange={(event) => setSource(event.target.value as SourceFilter | 'manual')}
              className="w-36"
              aria-label="Incident source filter"
            >
              {SOURCE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
            <IconButton label="Refresh incidents" icon={RefreshCw} onClick={refreshAll} />
            {canWrite ? (
              <Button variant="primary" icon={ClipboardPlus} onClick={openCreate}>
                New incident
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {STATUS_COLUMNS.map((status) => {
          const meta = INCIDENT_STATUS_META[status]
          return (
            <StatCard
              key={status}
              label={meta.label}
              value={all.data ? formatNumber(counts[status]) : '—'}
              icon={
                status === 'new'
                  ? CircleDot
                  : status === 'investigating'
                    ? Search
                    : status === 'contained'
                      ? ShieldCheck
                      : CheckCircle2
              }
              tone={status === 'new' ? 'accent' : status === 'investigating' ? 'warning' : status === 'contained' ? 'purple' : 'success'}
              hint={
                status === 'new'
                  ? 'Awaiting triage and ownership'
                  : status === 'investigating'
                    ? 'Analyst review in progress'
                    : status === 'contained'
                      ? 'Impact limited pending closure'
                      : 'Closed with recorded outcome'
              }
              loading={all.loading && !all.data}
            />
          )
        })}
      </div>

      <Panel className="mt-4">
        <div className="flex flex-col gap-3 border-b border-line/60 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <SectionHeader
            title="Response board"
            subtitle={`${list.data?.total ?? 0} incidents · ${source === 'all' ? 'all sources' : source}`}
          />
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={search} onChange={setSearch} placeholder="Search title, IP or description…" className="w-full sm:w-56" />
            <Select value={severity} onChange={(event) => setSeverity(event.target.value)} className="h-9 w-32 text-xs">
              <option value="">All severities</option>
              {SEVERITY_ORDER.map((item) => (
                <option key={item} value={item}>{SEVERITY_META[item].label}</option>
              ))}
            </Select>
          </div>
        </div>

        {list.loading && !list.data ? (
          <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, column) => (
              <div key={column} className="space-y-2">
                <div className="skeleton h-7 w-full" />
                {Array.from({ length: 3 }).map((__, card) => (
                  <div key={card} className="skeleton h-24 w-full" />
                ))}
              </div>
            ))}
          </div>
        ) : list.error ? (
          <ErrorState message={list.error} onRetry={list.refresh} compact />
        ) : (
          <div className="overflow-x-auto p-3">
            <div className="grid min-w-[1000px] grid-cols-4 gap-3">
              {STATUS_COLUMNS.map((status) => (
                <div key={status} className="rounded-xl border border-line/50 bg-base/25">
                  <div className="flex items-center justify-between border-b border-line/50 px-3 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <span className={cn('h-1.5 w-1.5 rounded-full', INCIDENT_STATUS_META[status].dot)} />
                      <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ink/85">
                        {INCIDENT_STATUS_META[status].label}
                      </span>
                    </div>
                    <span className="rounded border border-line/70 bg-elevated/60 px-1.5 py-0.5 font-mono text-[9px] text-muted">
                      {grouped[status].length}
                    </span>
                  </div>
                  <div className="min-h-[200px] space-y-2 p-2">
                    {grouped[status].length === 0 ? (
                      <div className="flex flex-col items-center justify-center px-3 py-10 text-center">
                        <ClipboardList className="mb-2 h-5 w-5 text-muted/30" />
                        <p className="text-[10px] text-muted/60">No incidents</p>
                      </div>
                    ) : (
                      grouped[status].map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => openDetail(item.id)}
                          className="group w-full rounded-lg border border-line/70 bg-panel/80 p-2.5 text-left transition hover:border-accent/25 hover:bg-elevated/70"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5">
                              <span className="h-1.5 w-1.5 rounded-full" style={{ background: SEVERITY_META[item.severity].hex }} />
                              <span className="font-mono text-[9px] text-muted/60">INC-{item.id}</span>
                            </span>
                            <SourceBadge source={item.source_mode} compact className="px-1 py-0 text-[7px]" />
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-[11px] font-medium leading-snug text-ink group-hover:text-accent">
                            {item.title}
                          </p>
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <SeverityBadge severity={item.severity} className="px-1 py-0 text-[7px]" />
                            {item.source_ip ? (
                              <span className="font-mono text-[9px] text-muted/70">{item.source_ip}</span>
                            ) : null}
                          </div>
                          <div className="mt-2 flex items-center justify-between border-t border-line/40 pt-1.5">
                            <span className="flex items-center gap-1 text-[9px] text-muted/70">
                              <UserRound className="h-2.5 w-2.5" />
                              {item.assignee_name ? item.assignee_name.split(' ')[0] : 'Unassigned'}
                            </span>
                            <span className="flex items-center gap-1 text-[8px] text-muted/60">
                              <MessageSquare className="h-2.5 w-2.5" /> {item.activities.length}
                            </span>
                          </div>
                          <p className="mt-1 text-[8px] text-muted/50">Updated {relativeTime(item.updated_at)}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Panel>

      <Modal
        open={Boolean(incidentId)}
        onClose={closeDetail}
        title={incident ? `Incident #${incident.id}` : 'Incident detail'}
        description={incident ? incident.title : 'Loading response record…'}
        icon={ClipboardList}
        size="lg"
        footer={<Button variant="secondary" onClick={closeDetail}>Close</Button>}
      >
        {detail.loading && !incident ? (
          <div className="space-y-3">
            <div className="skeleton h-6 w-64" />
            <div className="skeleton h-24 w-full" />
            <div className="skeleton h-40 w-full" />
          </div>
        ) : detail.error && !incident ? (
          <ErrorState message={detail.error} onRetry={detail.refresh} compact />
        ) : incident ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <IncidentStatusBadge status={incident.status} />
              <SeverityBadge severity={incident.severity} />
              <SourceBadge source={incident.source_mode} />
              {incident.alert_id ? (
                <Link
                  to={`/alerts?alert=${incident.alert_id}`}
                  onClick={closeDetail}
                  className="inline-flex items-center gap-1 rounded-md border border-line bg-elevated/60 px-2 py-0.5 text-[10px] text-muted transition hover:text-accent"
                >
                  Alert #{incident.alert_id} <ArrowRight className="h-2.5 w-2.5" />
                </Link>
              ) : null}
            </div>

            <p className="rounded-xl border border-line/60 bg-base/25 p-3.5 text-xs leading-relaxed text-ink/85">
              {incident.description || 'No description provided.'}
            </p>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-line/60 bg-base/25 p-3.5 text-[11px] sm:grid-cols-4">
              <div>
                <p className="text-[8px] uppercase tracking-[0.12em] text-muted/70">Source IP</p>
                <div className="mt-1"><IPAddress value={incident.source_ip} /></div>
              </div>
              <div>
                <p className="text-[8px] uppercase tracking-[0.12em] text-muted/70">Created by</p>
                <p className="mt-1 truncate text-ink/85">{incident.creator_name ?? 'System'}</p>
              </div>
              <div>
                <p className="text-[8px] uppercase tracking-[0.12em] text-muted/70">Created</p>
                <p className="mt-1 text-ink/85">{formatDateTime(incident.created_at)}</p>
              </div>
              <div>
                <p className="text-[8px] uppercase tracking-[0.12em] text-muted/70">Resolved</p>
                <p className="mt-1 text-ink/85">{incident.resolved_at ? formatDateTime(incident.resolved_at) : '—'}</p>
              </div>
            </div>

            {canWrite ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Severity">
                  <Select
                    value={incident.severity}
                    disabled={updating}
                    onChange={(event) => updateField({ severity: event.target.value as Severity })}
                  >
                    {SEVERITY_ORDER.map((item) => (
                      <option key={item} value={item}>{SEVERITY_META[item].label}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Owner">
                  <Select
                    value={incident.assigned_to ? String(incident.assigned_to) : ''}
                    disabled={updating}
                    onChange={(event) => updateField({ assigned_to: event.target.value ? Number(event.target.value) : null })}
                  >
                    <option value="">Unassigned</option>
                    {(users.data ?? []).map((user) => (
                      <option key={user.id} value={user.id}>{user.full_name} ({user.role})</option>
                    ))}
                  </Select>
                </Field>
              </div>
            ) : null}

            {canWrite ? (
              <div className="rounded-xl border border-line/60 bg-base/25 p-3">
                <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">Response actions</p>
                <div className="flex flex-wrap gap-2">
                  {transitionOptions.length ? (
                    transitionOptions.map((option) => (
                      <Button
                        key={option.status}
                        size="sm"
                        variant={option.variant}
                        loading={updating}
                        onClick={() => transition(option.status)}
                      >
                        {option.label}
                      </Button>
                    ))
                  ) : (
                    <span className="text-[10px] text-muted">No lifecycle transitions available.</span>
                  )}
                </div>
                <div className="mt-3">
                  <TextArea
                    rows={2}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="Update note (included with the next transition or added as an activity entry)…"
                    className="text-xs"
                  />
                  <div className="mt-1.5 flex justify-end">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={MessageSquare}
                      loading={updating}
                      disabled={note.trim().length < 2}
                      onClick={addNote}
                    >
                      Add activity note
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="rounded-lg border border-line/60 bg-base/25 px-3 py-2 text-[10px] text-muted">
                Viewer role: lifecycle transitions, assignment and notes require an analyst account.
              </p>
            )}

            <div>
              <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">
                Activity trail ({incident.activities.length})
              </p>
              <div className="relative max-h-[260px] space-y-2.5 overflow-y-auto pl-4 pr-1">
                <div className="absolute bottom-2 left-[5px] top-2 w-px bg-line/60" />
                {[...incident.activities].reverse().map((activity) => (
                  <div key={activity.id} className="relative">
                    <span className="absolute -left-4 top-1.5 h-2 w-2 rounded-full border border-base bg-accent" />
                    <div className="rounded-lg border border-line/50 bg-base/25 px-2.5 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="text-[10px] font-medium text-ink/85">
                          {activity.user_name ?? 'System'} · {titleCase(activity.action)}
                        </span>
                        <span className="text-[8px] text-muted/60">{formatDateTime(activity.created_at)}</span>
                      </div>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-muted">{activity.notes}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create incident"
        description="Record a manual response case. Link an alert from the Security Alerts page to inherit live or simulation provenance."
        icon={ClipboardPlus}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={creating} onClick={createIncident}>Create incident</Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <Field label="Title" required hint="Describe the concern without asserting an unverified compromise.">
            <TextInput
              value={form.title}
              onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
              placeholder="Investigate repeated authentication-port attempts"
              maxLength={180}
            />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Severity" required>
              <Select
                value={form.severity}
                onChange={(event) => setForm((current) => ({ ...current, severity: event.target.value as Severity }))}
              >
                {SEVERITY_ORDER.map((item) => (
                  <option key={item} value={item}>{SEVERITY_META[item].label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Source IP" hint="Optional. Used to associate local indicators.">
              <TextInput
                value={form.source_ip}
                onChange={(event) => setForm((current) => ({ ...current, source_ip: event.target.value }))}
                placeholder="192.168.1.24"
                className="font-mono"
              />
            </Field>
          </div>
          <Field label="Owner" hint="Optional. Analysts and administrators are assignable.">
            <Select
              value={form.assigned_to}
              onChange={(event) => setForm((current) => ({ ...current, assigned_to: event.target.value }))}
            >
              <option value="">Unassigned</option>
              {(users.data ?? []).map((user) => (
                <option key={user.id} value={user.id}>{user.full_name} ({user.role})</option>
              ))}
            </Select>
          </Field>
          <Field label="Description">
            <TextArea
              rows={4}
              value={form.description}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              placeholder="What was observed, what has been validated, and what action is required?"
            />
          </Field>
          <p className="flex items-start gap-1.5 rounded-lg border border-line/60 bg-base/30 px-2.5 py-2 text-[10px] leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-accent" />
            Do not include credentials, tokens or payload contents in incident descriptions or notes.
          </p>
        </div>
      </Modal>

      <DataNotice className="mt-4">
        Incidents are analyst records. Creating or resolving one does not alter network defenses. Use the
        activity trail to keep validation steps and decisions auditable.
      </DataNotice>
    </div>
  )
}
