export type Role = 'admin' | 'analyst' | 'viewer'
export type SourceMode = 'live' | 'simulation'
export type SourceFilter = 'all' | SourceMode
export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'informational'
export type AlertStatus = 'new' | 'acknowledged' | 'investigating' | 'resolved' | 'dismissed'
export type IncidentStatus = 'new' | 'investigating' | 'contained' | 'resolved'
export type ThreatStatus = 'open' | 'investigating' | 'acknowledged' | 'resolved' | 'false_positive'

export interface User {
  id: number
  username: string
  email: string
  full_name: string
  role: Role
  is_active: boolean
  created_at: string
  last_login: string | null
}

export interface AuthResponse {
  access_token: string
  token_type: string
  expires_in: number
  user: User
}

export interface Page<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}

export interface InterfaceInfo {
  name: string
  description: string
  ipv4: string | null
  mac: string | null
  is_up: boolean
  is_loopback: boolean
  source: string
}

export interface MonitoringStatus {
  running: boolean
  mode: SourceMode | null
  interface: string | null
  started_at: string | null
  scenario: string | null
  packets_captured: number
  last_error: string | null
  capture_available: boolean
  capture_backend: string
  npcap_available: boolean
  live_supported: boolean
}

export interface Packet {
  id: number
  event_id: string
  timestamp: string
  source_ip: string
  destination_ip: string
  source_port: number | null
  destination_port: number | null
  protocol: string
  packet_size: number
  direction: 'inbound' | 'outbound' | 'unknown'
  status: string
  tcp_flags: string | null
  source_mode: SourceMode
  interface: string | null
  info: string | null
}

export interface TrendValue {
  current: number
  previous: number
  change_percent: number | null
}

export interface DashboardSummary {
  total_packets: number
  total_connections: number
  threats_detected: number
  critical_alerts: number
  blocked_connections: number
  security_score: number | null
  security_score_available: boolean
  security_score_calculation: string
  trend: {
    packets: TrendValue
    threats: TrendValue
    alerts: TrendValue
  }
  source_filter: SourceFilter
  mode_breakdown: {
    packets: Record<SourceMode, number>
    threats: Record<SourceMode, number>
    alerts: Record<SourceMode, number>
  }
  monitoring: MonitoringStatus
  generated_at: string
}

export interface TrafficPoint {
  timestamp: string
  inbound_bytes: number
  outbound_bytes: number
  inbound_packets: number
  outbound_packets: number
  total_bytes: number
}

export interface TrafficResponse {
  minutes: number
  source_filter: SourceFilter
  series: TrafficPoint[]
  total_bytes: number
  total_packets: number
  inbound_bytes: number
  outbound_bytes: number
  average_bandwidth_bps: number
  current_bandwidth_bps: number
  generated_at: string
}

export interface DistributionItem {
  name: string
  value: number
  bytes?: number
}

export interface RecentEvent {
  id: string
  timestamp: string
  source_ip: string
  destination_ip: string | null
  protocol: string
  event_type: string
  severity: Severity
  status: string
  source_mode: SourceMode
  alert_id: number | null
  risk_score: number
}

export interface DashboardThreats {
  minutes: number
  source_filter: SourceFilter
  severity: Record<Severity, number>
  categories: DistributionItem[]
  protocols: DistributionItem[]
  top_sources: Array<{ ip: string; count: number }>
  recent_events: RecentEvent[]
  generated_at: string
}

export interface TrafficAnalysis {
  source_filter: SourceFilter
  range: { start: string; end: string; minutes: number; custom: boolean }
  series: TrafficPoint[]
  total_bytes: number
  total_packets: number
  inbound_bytes: number
  outbound_bytes: number
  average_bandwidth_bps: number
  protocols: DistributionItem[]
  top_sources: Array<{ ip: string; packets: number; bytes: number }>
  top_destinations: Array<{ ip: string; packets: number; bytes: number }>
  top_ports: Array<{ port: number; protocol: string; packets: number }>
  top_flows: Array<{
    source_ip: string
    destination_ip: string
    destination_port: number | null
    protocol: string
    packets: number
  }>
  monitoring: MonitoringStatus
  generated_at: string
}

export interface Threat {
  id: string
  timestamp: string
  source_ip: string
  destination_ip: string | null
  protocol: string
  category: string
  severity: Severity
  confidence: number
  risk_score: number
  reason: string
  recommendation: string
  status: ThreatStatus
  source_mode: SourceMode
  rule_id: string
  event_count: number
  is_verified: boolean
  details: Record<string, unknown> | null
  alert_id: number | null
}

export interface ThreatStatistics {
  days: number
  source_filter: SourceFilter
  total: number
  severity: Record<Severity, number>
  categories: DistributionItem[]
  protocols: DistributionItem[]
  statuses: Record<string, number>
  top_sources: Array<{ ip: string; count: number }>
  timeline: Array<{ date: string; threats: number }>
  average_confidence: number
  generated_at: string
}

export interface AlertNote {
  id: number
  alert_id: number
  user_id: number | null
  user_name: string | null
  note: string
  created_at: string
}

export interface Alert {
  id: number
  threat_id: string
  title: string
  description: string
  severity: Severity
  category: string
  source_ip: string
  destination_ip: string | null
  protocol: string
  status: AlertStatus
  source_mode: SourceMode
  acknowledged_at: string | null
  resolved_at: string | null
  created_at: string
  updated_at: string
  notes: AlertNote[]
  threat_reason: string | null
  recommendation: string | null
  confidence: number | null
  risk_score: number | null
  incident_id: number | null
}

export interface AlertStatistics {
  statuses: Record<string, number>
  open_by_severity: Record<string, number>
  new_high_priority_24h: number
  source_filter: SourceFilter
  generated_at: string
}

export interface IncidentActivity {
  id: number
  incident_id: number
  user_id: number | null
  user_name: string | null
  action: string
  notes: string
  created_at: string
}

export interface Incident {
  id: number
  title: string
  description: string
  severity: Severity
  status: IncidentStatus
  source_ip: string | null
  source_mode: SourceMode | 'manual'
  alert_id: number | null
  assigned_to: number | null
  assignee_name: string | null
  creator_name: string | null
  created_at: string
  updated_at: string
  resolved_at: string | null
  activities: IncidentActivity[]
}

export interface ScanPort {
  port: number
  state: string
  service: string
  product: string
  version: string
}

export interface ScanHost {
  ip: string
  hostname: string | null
  state: string
  ports: ScanPort[]
}

export interface Scan {
  id: string
  target: string
  scan_type: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  method: string
  authorized_confirmed: boolean
  hosts_found: number
  open_ports: number
  results: ScanHost[] | null
  error: string | null
  started_at: string | null
  completed_at: string | null
  created_at: string
}

export interface SettingItem {
  key: string
  value: string
  category: string
  description: string
  updated_at: string
}

export interface SettingsResponse {
  items: SettingItem[]
}

export interface AppInfo {
  name: string
  version: string
  environment: string
  organization: string
  capture: {
    capture_available: boolean
    live_supported: boolean
    npcap_available: boolean
    capture_backend: string
  }
  nmap_available: boolean
  scanner_allowlist: string[]
  ai_configured: boolean
  external_ip_intel_configured: boolean
  privacy: string
  generated_at: string
}

export interface IpIntel {
  address: string
  classification: {
    version: number
    is_private: boolean
    is_global: boolean
    is_loopback: boolean
    is_link_local: boolean
    is_multicast: boolean
    is_reserved: boolean
    category: string
    associated_interface: string | null
    associated_network: string | null
    network_note: string
  }
  external_intelligence: {
    available: boolean
    configured: boolean
    reason: string | null
    country: string | null
    organization: string | null
    asn: string | null
  }
  reverse_dns: string | null
  reverse_dns_note: string
  activity: {
    event_count: number
    bytes_observed: number
    threat_count: number
    alert_count: number
    incident_count: number
    first_seen: string | null
    last_seen: string | null
    source_modes: Record<string, number>
    top_ports: Array<{ port: number; protocol: string; count: number }>
  }
  risk: { score: number; band: string; basis: string }
  threats: Array<{
    id: string
    timestamp: string
    category: string
    severity: Severity
    source_ip: string
    destination_ip: string | null
    confidence: number
    risk_score: number
    source_mode: SourceMode
  }>
  alerts: Array<{
    id: number
    title: string
    severity: Severity
    status: AlertStatus
    created_at: string
    source_mode: SourceMode
  }>
  recent_events: Array<{
    timestamp: string
    source_ip: string
    destination_ip: string
    protocol: string
    destination_port: number | null
    source_mode: SourceMode
  }>
  generated_at: string
}

export interface RealtimeMessage {
  type: 'connected' | 'packet' | 'threat' | 'alert' | 'traffic_stats' | 'monitoring_status' | 'pong'
  data: any
}

export interface TrafficStats {
  window_seconds: number
  packets: number
  bytes: number
  threats: number
  alerts: number
  monitoring: MonitoringStatus
  generated_at: string
}

export interface ReportSummary {
  report_title: string
  organization: string
  generated_at: string
  period: { start: string; end: string; minutes: number; label: string }
  source_filter: SourceFilter
  source_label: string
  data_notice: string
  statistics: {
    packets: number
    bytes: number
    traffic_records: number
    threats: number
    alerts: number
    incidents: number
  }
  severity: Record<Severity, number>
  categories: DistributionItem[]
  protocols: DistributionItem[]
  top_source_ips: Array<{ ip: string; count: number }>
  alert_statuses: Record<string, number>
  incident_statuses: Record<string, number>
  recent_indicators: Array<{
    timestamp: string
    source_ip: string
    destination_ip: string | null
    category: string
    severity: Severity
    confidence: number
    source_mode: SourceMode
  }>
}

export interface SearchResults {
  query: string
  threats: Array<{ id: string; label: string; ip: string; severity: Severity; timestamp: string }>
  alerts: Array<{ id: number; label: string; severity: Severity; status: AlertStatus; timestamp: string }>
  incidents: Array<{ id: number; label: string; severity: Severity; status: IncidentStatus; timestamp: string }>
  ips: string[]
}
