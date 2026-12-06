import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  ClipboardCopy,
  Clock3,
  Globe2,
  History,
  Info,
  Network,
  Radar,
  Search,
  ShieldAlert,
  ShieldCheck,
  Waypoints,
} from 'lucide-react'
import {
  Button,
  DataNotice,
  EmptyState,
  ErrorState,
  PageHeader,
  Panel,
  SectionHeader,
  StatCard,
  TableSkeleton,
} from '../components/ui/primitives'
import { ChartLegend, ScoreGauge } from '../components/charts/charts'
import {
  AlertStatusBadge,
  IPAddress,
  ProtocolBadge,
  RiskBadge,
  SeverityBadge,
  SourceBadge,
} from '../components/ui/badges'
import { useApi } from '../hooks/useApi'
import { api } from '../lib/api'
import { SEVERITY_META } from '../lib/constants'
import {
  cn,
  formatBytes,
  formatDateTime,
  formatNumber,
  relativeTime,
  titleCase,
} from '../lib/utils'
import { useToast } from '../contexts/ToastContext'

const HISTORY_KEY = 'cyberguard.ipHistory'

export function IpIntelligencePage() {
  const toast = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const address = searchParams.get('address')?.trim() ?? ''
  const [query, setQuery] = useState(address)
  const [history, setHistory] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_KEY)
      return raw ? (JSON.parse(raw) as string[]) : []
    } catch {
      return []
    }
  })

  useEffect(() => {
    setQuery(address)
  }, [address])

  const intel = useApi(`ip:${address}`, () => api.ipIntel(address), {
    enabled: Boolean(address),
    pollMs: address ? 30000 : 0,
  })
  const recentPackets = useApi('ip:suggestions', () => api.packets({ limit: 60 }), {
    pollMs: 60000,
  })

  const observed = useMemo(() => {
    const seen = new Set<string>()
    recentPackets.data?.items.forEach((packet) => {
      seen.add(packet.source_ip)
      seen.add(packet.destination_ip)
    })
    return Array.from(seen)
      .filter((item) => item && item !== '0.0.0.0')
      .slice(0, 8)
  }, [recentPackets.data])

  const submit = (next: string) => {
    const value = next.trim()
    if (!value) return
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('address', value)
    setSearchParams(nextParams)
    setHistory((current) => {
      const updated = [value, ...current.filter((item) => item !== value)].slice(0, 6)
      localStorage.setItem(HISTORY_KEY, JSON.stringify(updated))
      return updated
    })
  }

  const data = intel.data
  const riskBand = data?.risk.band ?? 'none'

  const copyAddress = async () => {
    if (!address) return
    try {
      await navigator.clipboard.writeText(address)
      toast.success('Address copied', address)
    } catch {
      toast.error('Clipboard unavailable', 'Your browser blocked clipboard access.')
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Enrichment & context"
        title="IP intelligence"
        description="Local classification and observed activity for any IPv4 or IPv6 address. External reputation data is shown only when a provider is explicitly configured."
        icon={Globe2}
        actions={
          address ? (
            <>
              <Button variant="secondary" icon={ClipboardCopy} onClick={copyAddress}>
                Copy address
              </Button>
              <Button variant="ghost" icon={History} onClick={() => { setSearchParams(new URLSearchParams()); setQuery('') }}>
                Clear
              </Button>
            </>
          ) : null
        }
      />

      <Panel className="relative overflow-hidden p-4 sm:p-5">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-accent/[0.08]" />
        <div className="relative flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label htmlFor="ip-search" className="label">Address lookup</label>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                submit(query)
              }}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/70" />
                <input
                  id="ip-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="192.168.1.20, 10.0.0.5 or 203.0.113.50"
                  className="input h-11 pl-10 font-mono text-sm"
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
              <Button type="submit" variant="primary" size="lg" icon={Radar}>
                Investigate
              </Button>
            </form>
            <p className="mt-1.5 text-[10px] text-muted/70">
              Lookups run against local packet metadata, indicators, alerts and incidents. Reverse DNS is not
              queried unless a provider is configured.
            </p>
          </div>
        </div>

        {history.length ? (
          <div className="relative mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[9px] uppercase tracking-[0.12em] text-muted/60">Recent lookups</span>
            {history.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => submit(item)}
                className="rounded-md border border-line/70 bg-base/40 px-2 py-0.5 font-mono text-[10px] text-muted transition hover:border-accent/25 hover:text-accent"
              >
                {item}
              </button>
            ))}
          </div>
        ) : null}
      </Panel>

      {!address ? (
        <Panel className="mt-4">
          <EmptyState
            icon={Globe2}
            title="Investigate an IP address"
            description="Enter an address above, or pick one recently observed in packet metadata. Private addresses are matched against local interface configuration; public addresses are never scanned from this screen."
          />
          {observed.length ? (
            <div className="border-t border-line/50 px-4 py-3">
              <p className="mb-2 text-[9px] uppercase tracking-[0.14em] text-muted/60">Observed recently</p>
              <div className="flex flex-wrap gap-1.5">
                {observed.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => submit(item)}
                    className="rounded-md border border-line/70 bg-base/40 px-2 py-1 font-mono text-[10px] text-ink/80 transition hover:border-accent/30 hover:text-accent"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </Panel>
      ) : intel.error && !data ? (
        <Panel className="mt-4">
          <ErrorState
            message={intel.error}
            onRetry={address ? intel.refresh : undefined}
          />
        </Panel>
      ) : intel.loading && !data ? (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="panel p-4">
                <div className="skeleton h-3 w-20" />
                <div className="skeleton mt-3 h-7 w-16" />
              </div>
            ))}
          </div>
          <Panel><TableSkeleton rows={6} columns={4} /></Panel>
        </div>
      ) : data ? (
        <>
          <div className="mt-4 flex flex-col gap-2 rounded-xl border border-line/70 bg-panel/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-accent/20 bg-accent/[0.07] text-accent">
                <Globe2 className="h-4 w-4" />
              </span>
              <span className="font-mono text-lg font-semibold text-ink">{data.address}</span>
              <span className="rounded-md border border-line bg-elevated/60 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">
                {data.classification.category}
              </span>
              <RiskBadge score={data.risk.score} />
              {data.external_intelligence.available ? (
                <span className="rounded-md border border-success/25 bg-success/[0.07] px-2 py-0.5 text-[9px] uppercase tracking-[0.1em] text-success">
                  External data available
                </span>
              ) : (
                <span className="rounded-md border border-line bg-elevated/60 px-2 py-0.5 text-[9px] uppercase tracking-[0.1em] text-muted">
                  Local intelligence only
                </span>
              )}
            </div>
            <span className="text-[10px] text-muted">Generated {formatDateTime(data.generated_at)}</span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard
              label="Observed events"
              value={formatNumber(data.activity.event_count)}
              icon={Network}
              tone="cyan"
              hint={`${formatBytes(data.activity.bytes_observed)} total metadata`}
            />
            <StatCard
              label="Threat indicators"
              value={formatNumber(data.activity.threat_count)}
              icon={ShieldAlert}
              tone={data.activity.threat_count ? 'warning' : 'neutral'}
              hint="Rule detections involving this address"
            />
            <StatCard
              label="Related alerts"
              value={formatNumber(data.activity.alert_count)}
              icon={ShieldCheck}
              tone={data.activity.alert_count ? 'purple' : 'neutral'}
              hint={`${formatNumber(data.activity.incident_count)} linked incidents`}
            />
            <StatCard
              label="Risk score"
              value={data.risk.score ? `${data.risk.score}` : '0'}
              icon={Radar}
              tone={riskBand === 'critical' || riskBand === 'high' ? 'critical' : riskBand === 'medium' ? 'warning' : riskBand === 'low' ? 'cyan' : 'success'}
              hint={data.risk.basis}
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Panel className="p-4">
              <SectionHeader title="Address classification" subtitle="Computed from the standard IP address library" />
              <dl className="mt-3 space-y-2 text-[11px]">
                <Row label="Version" value={`IPv${data.classification.version}`} />
                <Row label="Scope" value={data.classification.is_private ? 'Private / non-routable' : data.classification.is_global ? 'Public / globally routable' : 'Special-purpose'} />
                <Row label="Loopback" value={data.classification.is_loopback ? 'Yes' : 'No'} />
                <Row label="Link-local" value={data.classification.is_link_local ? 'Yes' : 'No'} />
                <Row label="Multicast" value={data.classification.is_multicast ? 'Yes' : 'No'} />
                <Row label="Reserved" value={data.classification.is_reserved ? 'Yes' : 'No'} />
                <Row label="Associated interface" value={data.classification.associated_interface ?? 'Not matched'} />
                <Row label="Associated network" value={data.classification.associated_network ?? 'Not matched'} mono />
              </dl>
              <p className="mt-3 rounded-lg border border-line/60 bg-base/25 px-2.5 py-2 text-[10px] leading-relaxed text-muted">
                {data.classification.network_note}
              </p>
            </Panel>

            <Panel className="flex flex-col p-4">
              <SectionHeader title="Risk posture" subtitle="Highest indicator risk involving this address" />
              <div className="flex flex-1 items-center justify-center py-2">
                <ScoreGauge score={data.risk.score} label={`${titleCase(data.risk.band)} priority`} />
              </div>
              <div className="rounded-lg border border-line/60 bg-base/25 px-2.5 py-2 text-[10px] leading-relaxed text-muted">
                {data.risk.basis} Risk reflects indicator severity and confidence, not proof of malicious intent.
              </div>
            </Panel>

            <Panel className="p-4">
              <SectionHeader title="External intelligence" subtitle="Optional provider lookup" />
              <dl className="mt-3 space-y-2 text-[11px]">
                <Row label="Provider configured" value={data.external_intelligence.configured ? 'Yes' : 'No'} />
                <Row label="Lookup available" value={data.external_intelligence.available ? 'Yes' : 'No'} />
                <Row label="Country" value={data.external_intelligence.country ?? 'Not available'} />
                <Row label="Organization" value={data.external_intelligence.organization ?? 'Not available'} />
                <Row label="ASN" value={data.external_intelligence.asn ?? 'Not available'} />
                <Row label="Reverse DNS" value={data.reverse_dns ?? 'Not queried'} mono />
              </dl>
              <p className="mt-3 rounded-lg border border-line/60 bg-base/25 px-2.5 py-2 text-[10px] leading-relaxed text-muted">
                {data.external_intelligence.reason ?? 'External enrichment completed by the configured provider.'}{' '}
                {data.reverse_dns_note}
              </p>
            </Panel>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Panel className="p-4">
              <SectionHeader title="Activity window" subtitle="First and last observed metadata" />
              <div className="mt-3 space-y-3">
                <div className="flex items-start gap-2">
                  <Clock3 className="mt-0.5 h-3.5 w-3.5 text-accent" />
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.12em] text-muted/70">First seen</p>
                    <p className="text-[11px] text-ink/85">{data.activity.first_seen ? formatDateTime(data.activity.first_seen) : 'No local observations'}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Waypoints className="mt-0.5 h-3.5 w-3.5 text-purple" />
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.12em] text-muted/70">Last seen</p>
                    <p className="text-[11px] text-ink/85">{data.activity.last_seen ? formatDateTime(data.activity.last_seen) : 'No local observations'}</p>
                  </div>
                </div>
              </div>
              <div className="mt-3 border-t border-line/50 pt-3">
                <p className="mb-2 text-[9px] uppercase tracking-[0.12em] text-muted/70">Source mode split</p>
                <ChartLegend
                  items={Object.entries(data.activity.source_modes).map(([mode, count]) => ({
                    name: mode === 'live' ? 'Live' : 'Simulation',
                    color: mode === 'live' ? '#00D68F' : '#8B5CF6',
                    value: `${count} events`,
                  }))}
                />
                {Object.keys(data.activity.source_modes).length === 0 ? (
                  <p className="text-[10px] text-muted">No observations recorded.</p>
                ) : null}
              </div>
            </Panel>

            <Panel className="p-4 lg:col-span-2">
              <SectionHeader title="Frequently contacted ports" subtitle="Destination ports involving this address" />
              <div className="mt-3">
                {data.activity.top_ports.length ? (
                  <div className="space-y-2">
                    {data.activity.top_ports.map((port) => {
                      const max = Math.max(...data.activity.top_ports.map((item) => item.count))
                      return (
                        <div key={`${port.port}-${port.protocol}`} className="flex items-center gap-2">
                          <span className="w-12 font-mono text-[11px] text-ink/85">{port.port}</span>
                          <ProtocolBadge protocol={port.protocol} />
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line/45">
                            <div className="h-full rounded-full bg-cyan" style={{ width: `${(port.count / max) * 100}%` }} />
                          </div>
                          <span className="w-14 text-right font-mono text-[10px] text-muted">{formatNumber(port.count)}</span>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <EmptyState compact title="No destination ports recorded" description="Port data appears for TCP and UDP observations." />
                )}
              </div>
            </Panel>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Panel>
              <div className="flex items-center justify-between border-b border-line/60 px-4 py-3.5">
                <SectionHeader title="Threat indicators" subtitle={`${data.threats.length} most recent involving this address`} />
                <Link to="/threats" className="text-[10px] text-accent hover:underline">Register</Link>
              </div>
              {data.threats.length ? (
                <div className="divide-y divide-line/40">
                  {data.threats.slice(0, 8).map((threat) => (
                    <Link
                      key={threat.id}
                      to={`/threats?threat=${threat.id}`}
                      className="flex items-center gap-2 px-4 py-2.5 transition hover:bg-elevated/40"
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: SEVERITY_META[threat.severity].hex }} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] text-ink/90">{threat.category}</p>
                        <p className="text-[9px] text-muted">
                          {formatDateTime(threat.timestamp)} · {relativeTime(threat.timestamp)}
                        </p>
                      </div>
                      <SourceBadge source={threat.source_mode} compact className="px-1 py-0 text-[8px]" />
                      <SeverityBadge severity={threat.severity} className="px-1.5 py-0 text-[8px]" />
                    </Link>
                  ))}
                </div>
              ) : (
                <EmptyState compact icon={ShieldCheck} title="No indicators" description="This address has not triggered any detection rules." />
              )}
            </Panel>

            <Panel>
              <div className="flex items-center justify-between border-b border-line/60 px-4 py-3.5">
                <SectionHeader title="Security alerts" subtitle={`${data.alerts.length} related alert records`} />
                <Link to="/alerts" className="text-[10px] text-accent hover:underline">Queue</Link>
              </div>
              {data.alerts.length ? (
                <div className="divide-y divide-line/40">
                  {data.alerts.map((alert) => (
                    <Link
                      key={alert.id}
                      to={`/alerts?alert=${alert.id}`}
                      className="flex items-center gap-2 px-4 py-2.5 transition hover:bg-elevated/40"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] text-ink/90">{alert.title}</p>
                        <p className="text-[9px] text-muted">{formatDateTime(alert.created_at)}</p>
                      </div>
                      <SourceBadge source={alert.source_mode} compact className="px-1 py-0 text-[8px]" />
                      <AlertStatusBadge status={alert.status} className="px-1.5 py-0 text-[8px]" />
                    </Link>
                  ))}
                </div>
              ) : (
                <EmptyState compact icon={ShieldCheck} title="No related alerts" description="No alert records reference this address." />
              )}
            </Panel>
          </div>

          <Panel className="mt-4">
            <div className="border-b border-line/60 px-4 py-3.5">
              <SectionHeader title="Recent observations" subtitle="Latest packet metadata involving this address" />
            </div>
            {data.recent_events.length ? (
              <div className="overflow-x-auto">
                <table className="data-table min-w-[720px]">
                  <thead>
                    <tr>
                      <th>Observed</th>
                      <th>Source</th>
                      <th>Destination</th>
                      <th>Protocol</th>
                      <th>Port</th>
                      <th>Mode</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent_events.map((event, index) => (
                      <tr key={`${event.timestamp}-${index}`}>
                        <td className="whitespace-nowrap text-[11px] text-muted">{formatDateTime(event.timestamp)}</td>
                        <td><IPAddress value={event.source_ip} /></td>
                        <td><IPAddress value={event.destination_ip} /></td>
                        <td><ProtocolBadge protocol={event.protocol} /></td>
                        <td className="font-mono text-[11px] text-muted">{event.destination_port ?? '—'}</td>
                        <td><SourceBadge source={event.source_mode} compact /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState compact icon={Network} title="No observations" description="No packet metadata references this address in the local database." />
            )}
          </Panel>
        </>
      ) : null}

      <DataNotice className="mt-4">
        External country, organization and ASN values are only displayed when a configured provider returns
        them; CyberXecure never guesses reputation data. Risk reflects local indicators, not a confirmed
        compromise. Public scanning is not performed from this page.
      </DataNotice>
    </div>
  )
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={cn('max-w-[60%] truncate text-right text-ink/85', mono && 'font-mono text-[10px]')}>{value}</dd>
    </div>
  )
}
