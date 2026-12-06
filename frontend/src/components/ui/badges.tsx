import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Circle } from 'lucide-react'
import {
  ALERT_STATUS_META,
  INCIDENT_STATUS_META,
  ROLE_META,
  SEVERITY_META,
  SOURCE_META,
  THREAT_STATUS_META,
} from '../../lib/constants'
import { cn, titleCase } from '../../lib/utils'
import type {
  AlertStatus,
  IncidentStatus,
  Role,
  Severity,
  SourceMode,
  ThreatStatus,
} from '../../types/api'

const badgeBase =
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em]'

export function SeverityBadge({ severity, className }: { severity: Severity | string; className?: string }) {
  const meta = SEVERITY_META[severity as Severity] ?? SEVERITY_META.informational
  return (
    <span className={cn(badgeBase, meta.bg, meta.border, meta.text, className)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} />
      {meta.label}
    </span>
  )
}

export function AlertStatusBadge({ status, className }: { status: AlertStatus | string; className?: string }) {
  const meta = ALERT_STATUS_META[status as AlertStatus] ?? ALERT_STATUS_META.dismissed
  return (
    <span className={cn(badgeBase, meta.bg, meta.border, meta.text, className)}>{meta.label}</span>
  )
}

export function IncidentStatusBadge({
  status,
  className,
}: {
  status: IncidentStatus | string
  className?: string
}) {
  const meta = INCIDENT_STATUS_META[status as IncidentStatus] ?? INCIDENT_STATUS_META.new
  return (
    <span className={cn(badgeBase, meta.bg, meta.border, meta.text, className)}>{meta.label}</span>
  )
}

export function ThreatStatusBadge({ status, className }: { status: ThreatStatus | string; className?: string }) {
  const meta = THREAT_STATUS_META[status as ThreatStatus] ?? THREAT_STATUS_META.open
  return (
    <span className={cn(badgeBase, meta.bg, meta.border, meta.text, className)}>{meta.label}</span>
  )
}

export function SourceBadge({
  source,
  className,
  compact,
}: {
  source: SourceMode | 'manual' | string
  className?: string
  compact?: boolean
}) {
  if (source === 'manual') {
    return (
      <span className={cn(badgeBase, 'border-line bg-elevated text-muted', className)}>
        {compact ? 'MAN' : 'Manual'}
      </span>
    )
  }
  const meta = SOURCE_META[source as SourceMode] ?? SOURCE_META.simulation
  return (
    <span
      className={cn(badgeBase, meta.tone.bg, meta.tone.border, meta.tone.text, className)}
      title={meta.label}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', meta.tone.dot)} />
      {compact ? meta.short : meta.tone.label}
    </span>
  )
}

export function RoleBadge({ role, className }: { role: Role | string; className?: string }) {
  const meta = ROLE_META[role as Role] ?? ROLE_META.viewer
  return (
    <span className={cn(badgeBase, meta.bg, meta.border, meta.text, className)}>{meta.label}</span>
  )
}

export function RiskBadge({ score, className }: { score: number; className?: string }) {
  const band = score >= 80 ? 'critical' : score >= 60 ? 'high' : score >= 35 ? 'medium' : score > 0 ? 'low' : 'informational'
  return (
    <span className={cn(badgeBase, SEVERITY_META[band].bg, SEVERITY_META[band].border, SEVERITY_META[band].text, className)}>
      Risk {score}
    </span>
  )
}

export function ProtocolBadge({ protocol, className }: { protocol: string; className?: string }) {
  const tone =
    protocol === 'TCP'
      ? 'border-cyan/25 bg-cyan/[0.07] text-cyan'
      : protocol === 'UDP'
        ? 'border-purple/25 bg-purple/[0.08] text-purple'
        : protocol === 'DNS'
          ? 'border-[#38BDF8]/25 bg-[#38BDF8]/[0.07] text-[#5CC8FF]'
          : protocol === 'HTTPS'
            ? 'border-success/25 bg-success/[0.07] text-success'
            : protocol === 'HTTP'
              ? 'border-warning/25 bg-warning/[0.07] text-warning'
              : 'border-line bg-elevated/60 text-muted'
  return (
    <span className={cn('inline-flex rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold', tone, className)}>
      {protocol}
    </span>
  )
}

export function IPAddress({ value, className }: { value: string | null | undefined; className?: string }) {
  if (!value) return <span className="text-muted">—</span>
  const isAddress = /^[0-9a-fA-F:.]+$/.test(value) && (value.includes('.') || value.includes(':'))
  if (!isAddress) return <span className={cn('font-mono text-xs', className)}>{value}</span>
  return (
    <Link
      to={`/ip-intelligence?address=${encodeURIComponent(value)}`}
      className={cn(
        'group inline-flex items-center gap-1 font-mono text-xs text-ink/90 transition hover:text-accent',
        className,
      )}
      title={`Inspect ${value}`}
    >
      {value}
      <ArrowUpRight className="h-3 w-3 opacity-0 transition group-hover:opacity-70" />
    </Link>
  )
}

export function StatusDot({ active, label }: { active: boolean; label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium">
      <span className="relative flex h-2 w-2">
        {active ? <span className="absolute inset-0 animate-pulse-ring rounded-full bg-success/70" /> : null}
        <span className={cn('relative h-2 w-2 rounded-full', active ? 'bg-success' : 'bg-muted/60')} />
      </span>
      {label ? <span className={active ? 'text-success' : 'text-muted'}>{label}</span> : null}
    </span>
  )
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted/80">{label}</dt>
      <dd className="mt-1 truncate text-xs text-ink/90">{children}</dd>
    </div>
  )
}

export function CategoryChip({ category }: { category: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-line/80 bg-elevated/50 px-2 py-0.5 text-[11px] text-ink/85">
      <Circle className="h-1.5 w-1.5 fill-current text-accent/70" />
      {titleCase(category)}
    </span>
  )
}
