import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  BarChart3,
  BellRing,
  ClipboardList,
  Globe2,
  LayoutDashboard,
  Network,
  Radar,
  Settings as SettingsIcon,
  ShieldAlert,
} from 'lucide-react'
import type {
  AlertStatus,
  IncidentStatus,
  Role,
  Severity,
  SourceMode,
  ThreatStatus,
} from '../types/api'

export interface NavItem {
  label: string
  path: string
  icon: LucideIcon
  end?: boolean
  badge?: 'alerts'
}

export interface NavSection {
  title: string
  items: NavItem[]
}

export const NAV_SECTIONS: NavSection[] = [
  {
    title: 'Monitoring',
    items: [
      { label: 'Overview', path: '/', icon: LayoutDashboard, end: true },
      { label: 'Live Network Monitoring', path: '/monitoring', icon: Activity },
      { label: 'Traffic Analysis', path: '/traffic', icon: Network },
    ],
  },
  {
    title: 'Detection',
    items: [
      { label: 'Threat Detection', path: '/threats', icon: ShieldAlert },
      { label: 'Security Alerts', path: '/alerts', icon: BellRing, badge: 'alerts' },
      { label: 'IP Intelligence', path: '/ip-intelligence', icon: Globe2 },
    ],
  },
  {
    title: 'Response',
    items: [{ label: 'Incident Management', path: '/incidents', icon: ClipboardList }],
  },
  {
    title: 'Insights',
    items: [
      { label: 'Analytics & Reports', path: '/analytics', icon: BarChart3 },
      { label: 'Network Scanner', path: '/scanner', icon: Radar },
    ],
  },
  {
    title: 'System',
    items: [{ label: 'Settings', path: '/settings', icon: SettingsIcon }],
  },
]

export const SEVERITY_ORDER: Severity[] = [
  'critical',
  'high',
  'medium',
  'low',
  'informational',
]

export interface ToneMeta {
  label: string
  text: string
  bg: string
  border: string
  dot: string
  hex: string
}

export const SEVERITY_META: Record<Severity, ToneMeta> = {
  critical: {
    label: 'Critical',
    text: 'text-[#FF6B81]',
    bg: 'bg-[#FF4560]/10',
    border: 'border-[#FF4560]/30',
    dot: 'bg-[#FF4560]',
    hex: '#FF4560',
  },
  high: {
    label: 'High',
    text: 'text-[#FF9A62]',
    bg: 'bg-[#FF7A45]/10',
    border: 'border-[#FF7A45]/30',
    dot: 'bg-[#FF7A45]',
    hex: '#FF7A45',
  },
  medium: {
    label: 'Medium',
    text: 'text-[#FFC95C]',
    bg: 'bg-[#FFB547]/10',
    border: 'border-[#FFB547]/30',
    dot: 'bg-[#FFB547]',
    hex: '#FFB547',
  },
  low: {
    label: 'Low',
    text: 'text-[#5CC8FF]',
    bg: 'bg-[#38BDF8]/10',
    border: 'border-[#38BDF8]/30',
    dot: 'bg-[#38BDF8]',
    hex: '#38BDF8',
  },
  informational: {
    label: 'Info',
    text: 'text-[#9AA8BD]',
    bg: 'bg-[#64748B]/10',
    border: 'border-[#64748B]/30',
    dot: 'bg-[#94A3B8]',
    hex: '#94A3B8',
  },
}

export const ALERT_STATUS_META: Record<AlertStatus, ToneMeta> = {
  new: {
    label: 'New',
    text: 'text-cyan',
    bg: 'bg-cyan/10',
    border: 'border-cyan/30',
    dot: 'bg-cyan',
    hex: '#00D9FF',
  },
  acknowledged: {
    label: 'Acknowledged',
    text: 'text-[#FFC95C]',
    bg: 'bg-[#FFB547]/10',
    border: 'border-[#FFB547]/30',
    dot: 'bg-[#FFB547]',
    hex: '#FFB547',
  },
  investigating: {
    label: 'Investigating',
    text: 'text-[#B69CFF]',
    bg: 'bg-purple/10',
    border: 'border-purple/30',
    dot: 'bg-purple',
    hex: '#8B5CF6',
  },
  resolved: {
    label: 'Resolved',
    text: 'text-success',
    bg: 'bg-success/10',
    border: 'border-success/30',
    dot: 'bg-success',
    hex: '#00D68F',
  },
  dismissed: {
    label: 'Dismissed',
    text: 'text-muted',
    bg: 'bg-muted/10',
    border: 'border-line',
    dot: 'bg-muted',
    hex: '#8B9BB4',
  },
}

export const INCIDENT_STATUS_META: Record<IncidentStatus, ToneMeta> = {
  new: {
    label: 'New',
    text: 'text-cyan',
    bg: 'bg-cyan/10',
    border: 'border-cyan/30',
    dot: 'bg-cyan',
    hex: '#00D9FF',
  },
  investigating: {
    label: 'Investigating',
    text: 'text-[#FFC95C]',
    bg: 'bg-[#FFB547]/10',
    border: 'border-[#FFB547]/30',
    dot: 'bg-[#FFB547]',
    hex: '#FFB547',
  },
  contained: {
    label: 'Contained',
    text: 'text-[#B69CFF]',
    bg: 'bg-purple/10',
    border: 'border-purple/30',
    dot: 'bg-purple',
    hex: '#8B5CF6',
  },
  resolved: {
    label: 'Resolved',
    text: 'text-success',
    bg: 'bg-success/10',
    border: 'border-success/30',
    dot: 'bg-success',
    hex: '#00D68F',
  },
}

export const THREAT_STATUS_META: Record<ThreatStatus, ToneMeta> = {
  open: {
    label: 'Open',
    text: 'text-[#FF9A62]',
    bg: 'bg-[#FF7A45]/10',
    border: 'border-[#FF7A45]/30',
    dot: 'bg-[#FF7A45]',
    hex: '#FF7A45',
  },
  investigating: {
    label: 'Investigating',
    text: 'text-[#B69CFF]',
    bg: 'bg-purple/10',
    border: 'border-purple/30',
    dot: 'bg-purple',
    hex: '#8B5CF6',
  },
  acknowledged: {
    label: 'Acknowledged',
    text: 'text-[#FFC95C]',
    bg: 'bg-[#FFB547]/10',
    border: 'border-[#FFB547]/30',
    dot: 'bg-[#FFB547]',
    hex: '#FFB547',
  },
  resolved: {
    label: 'Resolved',
    text: 'text-success',
    bg: 'bg-success/10',
    border: 'border-success/30',
    dot: 'bg-success',
    hex: '#00D68F',
  },
  false_positive: {
    label: 'False positive',
    text: 'text-muted',
    bg: 'bg-muted/10',
    border: 'border-line',
    dot: 'bg-muted',
    hex: '#8B9BB4',
  },
}

export const ROLE_META: Record<Role, ToneMeta> = {
  admin: {
    label: 'Administrator',
    text: 'text-[#FF9A62]',
    bg: 'bg-[#FF7A45]/10',
    border: 'border-[#FF7A45]/30',
    dot: 'bg-[#FF7A45]',
    hex: '#FF7A45',
  },
  analyst: {
    label: 'Security Analyst',
    text: 'text-cyan',
    bg: 'bg-cyan/10',
    border: 'border-cyan/30',
    dot: 'bg-cyan',
    hex: '#00D9FF',
  },
  viewer: {
    label: 'Viewer',
    text: 'text-[#9AA8BD]',
    bg: 'bg-[#64748B]/10',
    border: 'border-[#64748B]/30',
    dot: 'bg-[#94A3B8]',
    hex: '#94A3B8',
  },
}

export const SOURCE_META: Record<SourceMode, { label: string; short: string; tone: ToneMeta }> = {
  live: {
    label: 'Live capture',
    short: 'LIVE',
    tone: {
      label: 'Live',
      text: 'text-success',
      bg: 'bg-success/10',
      border: 'border-success/30',
      dot: 'bg-success',
      hex: '#00D68F',
    },
  },
  simulation: {
    label: 'Simulated metadata',
    short: 'SIM',
    tone: {
      label: 'Simulation',
      text: 'text-purple',
      bg: 'bg-purple/10',
      border: 'border-purple/30',
      dot: 'bg-purple',
      hex: '#8B5CF6',
    },
  },
}

export const CHART_COLORS = [
  '#00D9FF',
  '#8B5CF6',
  '#2585FF',
  '#FFB547',
  '#FF4560',
  '#00D68F',
  '#38BDF8',
  '#F472B6',
]

export const SCENARIOS = [
  {
    id: 'port_scan',
    label: 'Port scan',
    description: 'Many destination ports from one source host.',
  },
  {
    id: 'brute_force',
    label: 'Brute force',
    description: 'Repeated attempts against authentication ports.',
  },
  {
    id: 'dns_anomaly',
    label: 'DNS anomaly',
    description: 'Burst of DNS queries to a resolver.',
  },
  {
    id: 'traffic_spike',
    label: 'Traffic spike',
    description: 'High packet volume in a short window.',
  },
  {
    id: 'suspicious_connection',
    label: 'Suspicious host',
    description: 'One host contacting many destinations.',
  },
] as const

export const TRAFFIC_RANGES = [
  { label: '15 min', minutes: 15 },
  { label: '1 hour', minutes: 60 },
  { label: '6 hours', minutes: 360 },
  { label: '24 hours', minutes: 1440 },
  { label: '7 days', minutes: 10080 },
] as const

export const REPORT_RANGES = [
  { label: 'Last 60 minutes', minutes: 60 },
  { label: 'Last 24 hours', minutes: 1440 },
  { label: 'Last 7 days', minutes: 10080 },
  { label: 'Last 30 days', minutes: 43200 },
] as const

export const READ_ONLY_ROLES: Role[] = ['viewer']
export const WRITE_ROLES: Role[] = ['admin', 'analyst']
