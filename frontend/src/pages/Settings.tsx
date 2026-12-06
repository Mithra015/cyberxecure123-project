import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Database,
  ExternalLink,
  Fingerprint,
  Info,
  KeyRound,
  LockKeyhole,
  Mail,
  MonitorCog,
  Palette,
  RefreshCw,
  Save,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserPlus,
  UserRound,
  UsersRound,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react'
import {
  Button,
  Checkbox,
  DataNotice,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  InlineLoading,
  Modal,
  PageHeader,
  Panel,
  SectionHeader,
  SegmentedControl,
  Select,
  StatCard,
  TableSkeleton,
  TextInput,
  Toggle,
} from '../components/ui/primitives'
import { RoleBadge, StatusDot } from '../components/ui/badges'
import { useApi } from '../hooks/useApi'
import { api } from '../lib/api'
import { ROLE_META, SEVERITY_META } from '../lib/constants'
import { cn, errorMessage, formatDateTime, relativeTime, titleCase } from '../lib/utils'
import { useAuth } from '../contexts/AuthContext'
import { useTheme, type AccentColor, type Density, type ThemeMode } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import type { Role, SettingItem, User } from '../types/api'

type TabId = 'profile' | 'appearance' | 'detection' | 'users' | 'about'

const TABS: Array<{ id: TabId; label: string; icon: typeof UserRound }> = [
  { id: 'profile', label: 'Profile & security', icon: UserRound },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'detection', label: 'Detection & system', icon: SlidersHorizontal },
  { id: 'users', label: 'User management', icon: UsersRound },
  { id: 'about', label: 'About & capabilities', icon: Info },
]

const CATEGORY_LABELS: Record<string, string> = {
  general: 'General',
  monitoring: 'Monitoring',
  detection: 'Detection thresholds',
  simulation: 'Simulation defaults',
  alerts: 'Alerting',
}

const SETTING_LABELS: Record<string, string> = {
  'app.organization': 'Organization name',
  'monitoring.default_interface': 'Preferred capture interface',
  'monitoring.capture_enabled': 'Record capture preference',
  'monitoring.retention_days': 'Event retention (days)',
  'detection.port_scan_window_seconds': 'Port scan window (seconds)',
  'detection.port_scan_unique_ports': 'Unique ports before indicator',
  'detection.syn_flood_window_seconds': 'SYN flood window (seconds)',
  'detection.syn_flood_threshold': 'SYN packets before indicator',
  'detection.brute_force_window_seconds': 'Brute force window (seconds)',
  'detection.brute_force_threshold': 'Attempts before indicator',
  'detection.dns_window_seconds': 'DNS anomaly window (seconds)',
  'detection.dns_threshold': 'DNS queries before indicator',
  'detection.traffic_window_seconds': 'Traffic spike window (seconds)',
  'detection.traffic_packet_threshold': 'Packets before spike indicator',
  'detection.cooldown_seconds': 'Duplicate detection cooldown',
  'detection.suspicious_ip_threshold': 'Detections before IP escalation',
  'simulation.scenario': 'Default simulation scenario',
  'simulation.intensity': 'Default simulation intensity',
  'alerts.notify_high': 'Prompt on high-priority alerts',
}

const BOOLEAN_KEYS = new Set(['monitoring.capture_enabled', 'alerts.notify_high'])
const ENUM_KEYS: Record<string, string[]> = {
  'simulation.scenario': ['mixed', 'normal', 'port_scan', 'dns_anomaly', 'brute_force', 'traffic_spike'],
  'simulation.intensity': ['low', 'medium', 'high'],
}
const TEXT_KEYS = new Set(['app.organization', 'monitoring.default_interface'])

const SCENARIO_LABELS: Record<string, string> = {
  mixed: 'Mixed activity',
  normal: 'Normal baseline',
  port_scan: 'Port scan',
  dns_anomaly: 'DNS anomaly',
  brute_force: 'Brute force',
  traffic_spike: 'Traffic spike',
}

const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (value: string) => value.length >= 8 },
  { label: 'Contains a letter', test: (value: string) => /[A-Za-z]/.test(value) },
  { label: 'Contains a number', test: (value: string) => /\d/.test(value) },
]

export function SettingsPage() {
  const { user, isAdmin, canWrite, updateUser } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const activeTab: TabId = TABS.some((tab) => tab.id === rawTab) ? (rawTab as TabId) : 'profile'

  const setTab = (tab: TabId) => {
    const next = new URLSearchParams(searchParams)
    next.set('tab', tab)
    setSearchParams(next, { replace: true })
  }

  const tab = !isAdmin && activeTab === 'users' ? 'profile' : activeTab

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="System configuration"
        title="Settings"
        description="Manage your account, presentation preferences, detection thresholds and, for administrators, user access."
        icon={Settings2}
        actions={
          <span className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-panel/60 px-3 text-[11px] text-muted">
            <RoleBadge role={user?.role ?? 'viewer'} />
            {user?.role === 'viewer' ? 'Read-only' : user?.role === 'analyst' ? 'Operational access' : 'Full access'}
          </span>
        }
      />

      <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl border border-line bg-base/50 p-1 scrollbar-none">
        {TABS.filter((item) => item.id !== 'users' || isAdmin).map((item) => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition',
                active ? 'bg-elevated text-ink shadow-sm ring-1 ring-line/80' : 'text-muted hover:text-ink',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          )
        })}
      </div>

      {tab === 'profile' ? <ProfileTab /> : null}
      {tab === 'appearance' ? <AppearanceTab /> : null}
      {tab === 'detection' ? <DetectionTab /> : null}
      {tab === 'users' && isAdmin ? <UsersTab /> : null}
      {tab === 'about' ? <AboutTab /> : null}

      {!canWrite ? (
        <DataNotice className="mt-4" compact>
          Your Viewer account has read-only access. Detection settings, user management and operational
          actions require an administrator or analyst role.
        </DataNotice>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ Profile */

function ProfileTab() {
  const { user, refreshUser } = useAuth()
  const toast = useToast()
  const [profile, setProfile] = useState({ full_name: user?.full_name ?? '', email: user?.email ?? '' })
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)

  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' })
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)

  useEffect(() => {
    setProfile({ full_name: user?.full_name ?? '', email: user?.email ?? '' })
  }, [user?.full_name, user?.email])

  const saveProfile = async () => {
    setProfileError(null)
    if (profile.full_name.trim().length < 2) {
      setProfileError('Enter your full name (at least 2 characters).')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim())) {
      setProfileError('Enter a valid email address.')
      return
    }
    setSavingProfile(true)
    try {
      await api.updateProfile({
        full_name: profile.full_name.trim(),
        email: profile.email.trim(),
      })
      await refreshUser()
      toast.success('Profile updated', 'Your account details were saved.')
    } catch (error) {
      setProfileError(errorMessage(error))
    } finally {
      setSavingProfile(false)
    }
  }

  const changePassword = async () => {
    setPasswordError(null)
    if (passwords.next !== passwords.confirm) {
      setPasswordError('The new passwords do not match.')
      return
    }
    if (PASSWORD_RULES.some((rule) => !rule.test(passwords.next))) {
      setPasswordError('The new password must be at least 8 characters and include a letter and a number.')
      return
    }
    setSavingPassword(true)
    try {
      await api.changePassword({
        current_password: passwords.current,
        new_password: passwords.next,
      })
      setPasswords({ current: '', next: '', confirm: '' })
      toast.success('Password changed', 'Use the new password at your next sign-in.')
    } catch (error) {
      setPasswordError(errorMessage(error))
    } finally {
      setSavingPassword(false)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.4fr_1fr]">
      <div className="space-y-4">
        <Panel>
          <div className="flex items-center justify-between gap-3 border-b border-line/60 px-4 py-3.5">
            <SectionHeader title="Account profile" subtitle="Display name and contact address" />
            <RoleBadge role={user?.role ?? 'viewer'} />
          </div>
          <div className="space-y-4 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Username" hint="Usernames are managed by an administrator.">
                <TextInput value={user?.username ?? ''} disabled className="font-mono" />
              </Field>
              <Field label="Role">
                <TextInput value={ROLE_META[user?.role ?? 'viewer'].label} disabled />
              </Field>
            </div>
            <Field label="Full name" required>
              <TextInput
                value={profile.full_name}
                onChange={(event) => setProfile((current) => ({ ...current, full_name: event.target.value }))}
                placeholder="Your display name"
                maxLength={120}
              />
            </Field>
            <Field label="Email address" required hint="Used for local account identification only.">
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/70" />
                <TextInput
                  type="email"
                  value={profile.email}
                  onChange={(event) => setProfile((current) => ({ ...current, email: event.target.value }))}
                  className="pl-9"
                  placeholder="you@organization.local"
                />
              </div>
            </Field>

            {profileError ? (
              <p className="flex items-start gap-1.5 rounded-lg border border-critical/25 bg-critical/[0.07] px-3 py-2 text-[11px] text-[#FF9AAB]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {profileError}
              </p>
            ) : null}

            <div className="flex items-center justify-between gap-2 border-t border-line/50 pt-3">
              <p className="text-[10px] text-muted">
                Account created {user ? formatDateTime(user.created_at) : '—'}
              </p>
              <Button variant="primary" icon={Save} loading={savingProfile} onClick={saveProfile}>
                Save profile
              </Button>
            </div>
          </div>
        </Panel>

        <Panel>
          <div className="border-b border-line/60 px-4 py-3.5">
            <SectionHeader
              title="Change password"
              subtitle="Update the credential used for this local account"
            />
          </div>
          <div className="space-y-4 p-4">
            <Field label="Current password" required>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/70" />
                <TextInput
                  type="password"
                  value={passwords.current}
                  onChange={(event) => setPasswords((current) => ({ ...current, current: event.target.value }))}
                  className="pl-9"
                  autoComplete="current-password"
                />
              </div>
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="New password" required>
                <TextInput
                  type="password"
                  value={passwords.next}
                  onChange={(event) => setPasswords((current) => ({ ...current, next: event.target.value }))}
                  autoComplete="new-password"
                />
              </Field>
              <Field label="Confirm new password" required>
                <TextInput
                  type="password"
                  value={passwords.confirm}
                  onChange={(event) => setPasswords((current) => ({ ...current, confirm: event.target.value }))}
                  autoComplete="new-password"
                />
              </Field>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {PASSWORD_RULES.map((rule) => {
                const passed = rule.test(passwords.next)
                return (
                  <span
                    key={rule.label}
                    className={cn('inline-flex items-center gap-1 text-[10px]', passed ? 'text-success' : 'text-muted/60')}
                  >
                    {passed ? <Check className="h-3 w-3" /> : <XCircle className="h-3 w-3 opacity-40" />}
                    {rule.label}
                  </span>
                )
              })}
            </div>
            {passwordError ? (
              <p className="flex items-start gap-1.5 rounded-lg border border-critical/25 bg-critical/[0.07] px-3 py-2 text-[11px] text-[#FF9AAB]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {passwordError}
              </p>
            ) : null}
            <div className="flex justify-end border-t border-line/50 pt-3">
              <Button variant="secondary" icon={KeyRound} loading={savingPassword} onClick={changePassword}>
                Change password
              </Button>
            </div>
          </div>
        </Panel>
      </div>

      <div className="space-y-4">
        <Panel className="p-4">
          <SectionHeader title="Session & access" subtitle="Shortcuts for account policy" />
          <dl className="mt-3 space-y-2.5 text-[11px]">
            <Row label="Account status" value={user?.is_active ? 'Active' : 'Disabled'} />
            <Row label="Role scope" value={ROLE_META[user?.role ?? 'viewer'].label} />
            <Row label="Last sign-in" value={user?.last_login ? formatDateTime(user.last_login) : 'Not recorded'} />
            <Row label="Token type" value="JWT bearer (local)" />
            <Row label="WebSocket auth" value="First-message token" />
          </dl>
          <div className="mt-3 rounded-lg border border-line/60 bg-base/25 px-2.5 py-2 text-[10px] leading-relaxed text-muted">
            Session tokens are held in local storage for this demonstration. In a production deployment,
            use short-lived tokens, secure cookies and centralized identity.
          </div>
        </Panel>

        <Panel className="p-4">
          <SectionHeader title="Role capabilities" subtitle="What your account can do" />
          <ul className="mt-3 space-y-2 text-[11px]">
            <Capability label="View dashboards, packets, alerts and reports" enabled />
            <Capability label="Download CSV and PDF reports" enabled />
            <Capability label="Start capture and generate simulations" enabled={canWriteRole(user?.role)} />
            <Capability label="Triage alerts and manage incidents" enabled={canWriteRole(user?.role)} />
            <Capability label="Run authorized network scans" enabled={canWriteRole(user?.role)} />
            <Capability label="Manage users and detection settings" enabled={user?.role === 'admin'} />
          </ul>
        </Panel>

        <Panel className="p-4">
          <SectionHeader title="Security practice" subtitle="Recommended for this deployment" />
          <ul className="mt-3 space-y-2 text-[11px] text-muted">
            <li className="flex gap-2">
              <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-accent" />
              Change the seeded administrator password before sharing this environment.
            </li>
            <li className="flex gap-2">
              <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-accent" />
              Use dedicated analyst accounts rather than shared credentials.
            </li>
            <li className="flex gap-2">
              <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-accent" />
              Never store credentials, tokens or payload content in notes.
            </li>
          </ul>
        </Panel>
      </div>
    </div>
  )
}

function canWriteRole(role: Role | undefined): boolean {
  return role === 'admin' || role === 'analyst'
}

/* --------------------------------------------------------------- Appearance */

function AppearanceTab() {
  const theme = useTheme()
  const toast = useToast()

  const themeOptions: Array<{ value: ThemeMode; label: string; description: string; swatch: string }> = [
    {
      value: 'midnight',
      label: 'Midnight',
      description: 'Balanced navy base with cooler panels.',
      swatch: 'linear-gradient(135deg, #080D18, #121D30)',
    },
    {
      value: 'deep-navy',
      label: 'Deep navy',
      description: 'Darker, higher-contrast command view.',
      swatch: 'linear-gradient(135deg, #050E1E, #0E1E37)',
    },
  ]

  const accentOptions: Array<{ value: AccentColor; label: string; hex: string }> = [
    { value: 'cyan', label: 'Cyan', hex: '#00D9FF' },
    { value: 'blue', label: 'Electric blue', hex: '#2585FF' },
    { value: 'purple', label: 'Violet', hex: '#8B5CF6' },
  ]

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.3fr_1fr]">
      <div className="space-y-4">
        <Panel>
          <div className="border-b border-line/60 px-4 py-3.5">
            <SectionHeader
              title="Theme"
              subtitle="Appearance preferences are stored in this browser only."
            />
          </div>
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
            {themeOptions.map((option) => {
              const active = theme.theme === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => theme.setTheme(option.value)}
                  className={cn(
                    'rounded-xl border p-3 text-left transition',
                    active
                      ? 'border-accent/40 bg-accent/[0.06] ring-1 ring-accent/20'
                      : 'border-line/70 bg-base/25 hover:border-accent/25',
                  )}
                >
                  <div
                    className="mb-2.5 h-16 rounded-lg border border-line/60"
                    style={{ background: option.swatch }}
                  >
                    <div className="flex h-full items-end gap-1 p-2">
                      <span className="h-2 w-10 rounded-full bg-white/10" />
                      <span className="h-2 w-6 rounded-full bg-accent/60" />
                      <span className="ml-auto h-4 w-4 rounded-full border border-white/10 bg-purple/40" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-ink">{option.label}</span>
                    {active ? <CheckCircle2 className="h-3.5 w-3.5 text-accent" /> : null}
                  </div>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-muted">{option.description}</p>
                </button>
              )
            })}
          </div>
        </Panel>

        <Panel>
          <div className="border-b border-line/60 px-4 py-3.5">
            <SectionHeader title="Accent colour" subtitle="Highlights, buttons and chart emphasis" />
          </div>
          <div className="flex flex-wrap gap-3 p-4">
            {accentOptions.map((option) => {
              const active = theme.accent === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => theme.setAccent(option.value)}
                  className={cn(
                    'flex items-center gap-2.5 rounded-xl border px-3 py-2 transition',
                    active ? 'border-accent/40 bg-accent/[0.06]' : 'border-line/70 bg-base/25 hover:border-accent/25',
                  )}
                >
                  <span
                    className="h-4 w-4 rounded-full"
                    style={{ background: option.hex, boxShadow: `0 0 14px ${option.hex}66` }}
                  />
                  <span className="text-xs text-ink">{option.label}</span>
                  {active ? <Check className="h-3.5 w-3.5 text-accent" /> : null}
                </button>
              )
            })}
          </div>
        </Panel>

        <Panel>
          <div className="border-b border-line/60 px-4 py-3.5">
            <SectionHeader title="Layout density" subtitle="Adjust table and control spacing" />
          </div>
          <div className="space-y-4 p-4">
            <SegmentedControl
              options={[
                { value: 'comfortable' as Density, label: 'Comfortable' },
                { value: 'compact' as Density, label: 'Compact' },
              ]}
              value={theme.density}
              onChange={theme.setDensity}
            />
            <Toggle
              checked={theme.reducedMotion}
              onChange={theme.setReducedMotion}
              label="Reduce motion"
              description="Disable non-essential animations and transitions across the interface."
            />
          </div>
        </Panel>
      </div>

      <div className="space-y-4">
        <Panel className="p-4">
          <SectionHeader title="Live preview" subtitle="A sample of the current appearance" />
          <div className="mt-3 overflow-hidden rounded-xl border border-line/70 bg-base/40">
            <div className="flex items-center justify-between border-b border-line/60 bg-panel/80 px-3 py-2">
              <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
                <MonitorCog className="h-3 w-3 text-accent" /> SOC panel
              </span>
              <span className="flex items-center gap-1 text-[9px] text-success">
                <StatusDot active /> Live
              </span>
            </div>
            <div className="space-y-2 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted">Threat indicators</span>
                <span className="font-mono text-[13px] font-semibold text-ink">1,284</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-line/50">
                <div className="h-full w-2/3 rounded-full bg-accent" />
              </div>
              <div className="flex gap-1.5">
                <span className="rounded border border-critical/30 bg-critical/10 px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-[0.08em] text-[#FF8A9C]">
                  Critical
                </span>
                <span className="rounded border border-success/30 bg-success/10 px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-[0.08em] text-success">
                  Resolved
                </span>
                <span className="rounded border border-line bg-elevated px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Sim
                </span>
              </div>
            </div>
          </div>
        </Panel>

        <Panel className="p-4">
          <SectionHeader title="Reset appearance" subtitle="Return to the default SOC palette" />
          <p className="mt-2 text-[10px] leading-relaxed text-muted">
            Restores the midnight theme, cyan accent, comfortable density and full motion. This does not
            affect any security data or account settings.
          </p>
          <Button
            variant="secondary"
            icon={RefreshCw}
            className="mt-3 w-full"
            onClick={() => {
              theme.reset()
              toast.info('Appearance reset', 'Default display preferences have been restored.')
            }}
          >
            Restore defaults
          </Button>
        </Panel>

        <div className="rounded-xl border border-line/70 bg-base/35 px-3.5 py-2.5 text-[10px] leading-relaxed text-muted">
          <span className="inline-flex items-center gap-1 font-medium text-ink/80">
            <Palette className="h-3 w-3 text-accent" /> Stored locally:
          </span>{' '}
          preferences never leave this browser and are not written to the CyberXecure database.
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ Detection */

function DetectionTab() {
  const { isAdmin } = useAuth()
  const toast = useToast()
  const settings = useApi('settings:all', () => api.settings())
  const [values, setValues] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!settings.data) return
    setValues(
      Object.fromEntries(settings.data.items.map((item) => [item.key, item.value])),
    )
  }, [settings.data])

  const loaded = useMemo(
    () => Object.fromEntries((settings.data?.items ?? []).map((item) => [item.key, item.value])),
    [settings.data],
  )

  const grouped = useMemo(() => {
    const map = new Map<string, SettingItem[]>()
    for (const item of settings.data?.items ?? []) {
      const list = map.get(item.category) ?? []
      list.push(item)
      map.set(item.category, list)
    }
    return Array.from(map.entries()).sort(([a], [b]) => {
      const order = ['general', 'monitoring', 'detection', 'simulation', 'alerts']
      return order.indexOf(a) - order.indexOf(b)
    })
  }, [settings.data])

  const dirtyKeys = useMemo(
    () => Object.keys(values).filter((key) => loaded[key] !== undefined && values[key] !== loaded[key]),
    [values, loaded],
  )

  const save = async () => {
    setError(null)
    if (!dirtyKeys.length) {
      toast.info('No changes to save', 'Adjust a setting before saving.')
      return
    }
    setSaving(true)
    try {
      const payload = Object.fromEntries(dirtyKeys.map((key) => [key, values[key]]))
      const result = await api.updateSettings(payload)
      settings.setData(result)
      toast.success(
        'Settings saved',
        `${dirtyKeys.length} configuration value${dirtyKeys.length === 1 ? '' : 's'} updated. Detection rules reload immediately.`,
      )
    } catch (caught) {
      const message = errorMessage(caught)
      setError(message)
      toast.error('Settings could not be saved', message)
    } finally {
      setSaving(false)
    }
  }

  if (settings.loading && !settings.data) {
    return (
      <Panel>
        <div className="space-y-3 p-4">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="skeleton h-10 w-full" />
          ))}
        </div>
      </Panel>
    )
  }

  if (settings.error && !settings.data) {
    return (
      <Panel>
        <ErrorState message={settings.error} onRetry={settings.refresh} />
      </Panel>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.5fr_1fr]">
      <div className="space-y-4">
        {grouped.map(([category, items]) => (
          <Panel key={category}>
            <div className="flex items-center justify-between gap-2 border-b border-line/60 px-4 py-3.5">
              <SectionHeader
                title={CATEGORY_LABELS[category] ?? titleCase(category)}
                subtitle={
                  category === 'detection'
                    ? 'Sliding-window thresholds used by the detection engine.'
                    : category === 'monitoring'
                      ? 'Capture and retention preferences.'
                      : category === 'simulation'
                        ? 'Defaults applied when starting a new simulation.'
                        : category === 'alerts'
                          ? 'Notification preferences for triage.'
                          : 'Deployment identity and general preferences.'
                }
              />
              {!isAdmin ? (
                <span className="rounded-md border border-line bg-elevated/60 px-1.5 py-0.5 text-[8px] uppercase tracking-[0.1em] text-muted">
                  Read-only
                </span>
              ) : null}
            </div>
            <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
              {items.map((item) => (
                <SettingField
                  key={item.key}
                  item={item}
                  value={values[item.key] ?? item.value}
                  disabled={!isAdmin || saving}
                  onChange={(value) =>
                    setValues((current) => ({ ...current, [item.key]: value }))
                  }
                  dirty={loaded[item.key] !== undefined && values[item.key] !== loaded[item.key]}
                />
              ))}
            </div>
          </Panel>
        ))}

        {!grouped.length ? (
          <Panel>
            <EmptyState
              icon={SlidersHorizontal}
              title="No configurable settings"
              description="The backend did not return any settings records."
            />
          </Panel>
        ) : null}
      </div>

      <div className="space-y-4">
        <Panel className="p-4">
          <SectionHeader title="Save configuration" subtitle="Applies to new detection windows immediately" />
          <div className="mt-3 space-y-2 text-[11px]">
            <Row label="Pending changes" value={String(dirtyKeys.length)} />
            <Row label="Total settings" value={String(settings.data?.items.length ?? 0)} />
            <Row label="Write permission" value={isAdmin ? 'Administrator' : 'Read-only'} />
          </div>
          {error ? (
            <p className="mt-3 rounded-lg border border-critical/25 bg-critical/[0.07] px-3 py-2 text-[11px] text-[#FF9AAB]">
              {error}
            </p>
          ) : null}
          {isAdmin ? (
            <>
              <Button
                variant="primary"
                icon={Save}
                className="mt-3 w-full"
                loading={saving}
                disabled={!dirtyKeys.length}
                onClick={save}
              >
                Save {dirtyKeys.length ? `${dirtyKeys.length} change${dirtyKeys.length === 1 ? '' : 's'}` : 'settings'}
              </Button>
              <button
                type="button"
                disabled={!dirtyKeys.length || saving}
                onClick={() => setValues({ ...loaded })}
                className="mt-2 w-full rounded-lg py-1.5 text-[10px] text-muted transition hover:text-ink disabled:opacity-40"
              >
                Discard unsaved changes
              </button>
            </>
          ) : (
            <p className="mt-3 rounded-lg border border-line/60 bg-base/25 px-2.5 py-2 text-[10px] text-muted">
              An administrator can edit these values. Your account can review the active thresholds used by
              the detection engine.
            </p>
          )}
        </Panel>

        <Panel className="p-4">
          <SectionHeader title="How thresholds work" subtitle="Rule evaluation model" />
          <ul className="mt-3 space-y-2 text-[10px] leading-relaxed text-muted">
            <li className="flex gap-2">
              <Fingerprint className="mt-0.5 h-3 w-3 shrink-0 text-accent" />
              Rules evaluate sliding windows of packet metadata, grouped by source host and destination
              context.
            </li>
            <li className="flex gap-2">
              <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-purple" />
              A higher threshold means fewer, more sustained indicators. A lower threshold increases
              sensitivity and false positives.
            </li>
            <li className="flex gap-2">
              <Database className="mt-0.5 h-3 w-3 shrink-0 text-cyan" />
              Changing a value affects future detections; stored indicators and alerts are not rewritten.
            </li>
          </ul>
          <div className="mt-3 rounded-lg border border-line/60 bg-base/25 px-2.5 py-2 text-[10px] leading-relaxed text-muted">
            Defaults are tuned for demonstration traffic. Review them against your own baseline before
            relying on alert volume.
          </div>
        </Panel>
      </div>
    </div>
  )
}

function SettingField({
  item,
  value,
  disabled,
  onChange,
  dirty,
}: {
  item: SettingItem
  value: string
  disabled: boolean
  onChange: (value: string) => void
  dirty: boolean
}) {
  const label = SETTING_LABELS[item.key] ?? titleCase(item.key.split('.').pop() ?? item.key)
  const isBoolean = BOOLEAN_KEYS.has(item.key)
  const isEnum = Boolean(ENUM_KEYS[item.key])
  const isText = TEXT_KEYS.has(item.key)

  if (isBoolean) {
    return (
      <div
        className={cn(
          'rounded-xl border p-3 sm:col-span-2',
          dirty ? 'border-accent/30 bg-accent/[0.03]' : 'border-line/60 bg-base/25',
        )}
      >
        <Toggle
          checked={value === 'true'}
          onChange={(checked) => onChange(checked ? 'true' : 'false')}
          disabled={disabled}
          label={label}
          description={item.description}
        />
      </div>
    )
  }

  return (
    <Field label={label} hint={item.description}>
      {isEnum ? (
        <Select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
          {(ENUM_KEYS[item.key] ?? []).map((option) => (
            <option key={option} value={option}>
              {SCENARIO_LABELS[option] ?? titleCase(option)}
            </option>
          ))}
        </Select>
      ) : (
        <TextInput
          value={value}
          disabled={disabled}
          inputMode={isText ? undefined : 'numeric'}
          className={cn(!isText && 'font-mono', dirty && 'border-accent/40')}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {dirty ? <span className="mt-1 block text-[9px] text-accent">Unsaved change</span> : null}
    </Field>
  )
}

/* ------------------------------------------------------------------ Users */

function UsersTab() {
  const { user: currentUser } = useAuth()
  const toast = useToast()
  const users = useApi('settings:users', () => api.users())
  const [createOpen, setCreateOpen] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [form, setForm] = useState({
    username: '',
    full_name: '',
    email: '',
    password: '',
    role: 'viewer' as Role,
    confirmed: false,
  })
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  const resetForm = () =>
    setForm({ username: '', full_name: '', email: '', password: '', role: 'viewer', confirmed: false })

  const createUser = async () => {
    setCreateError(null)
    if (!form.confirmed) {
      setCreateError('Confirm that the account holder is authorized to access this platform.')
      return
    }
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) {
      setCreateError('Password must be at least 8 characters and include a letter and a number.')
      return
    }
    setCreating(true)
    try {
      await api.createUser({
        username: form.username.trim(),
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
      })
      toast.success('User created', `${form.full_name.trim()} can now sign in with the ${ROLE_META[form.role].label} role.`)
      setCreateOpen(false)
      resetForm()
      users.refresh()
    } catch (error) {
      setCreateError(errorMessage(error))
    } finally {
      setCreating(false)
    }
  }

  const changeRole = async (target: User, role: Role) => {
    setBusyId(target.id)
    try {
      await api.updateUserRole(target.id, role)
      toast.success('Role updated', `${target.full_name} is now a ${ROLE_META[role].label}.`)
      users.refresh()
    } catch (error) {
      toast.error('Role change rejected', errorMessage(error))
    } finally {
      setBusyId(null)
    }
  }

  const changeActive = async (target: User, isActive: boolean) => {
    setBusyId(target.id)
    try {
      await api.updateUserActive(target.id, isActive)
      toast.success(
        isActive ? 'Account activated' : 'Account deactivated',
        `${target.full_name} is now ${isActive ? 'active' : 'disabled'}.`,
      )
      users.refresh()
    } catch (error) {
      toast.error('Account change rejected', errorMessage(error))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Total accounts"
          value={users.data ? String(users.data.length) : '—'}
          icon={UsersRound}
          tone="accent"
          hint="Local platform identities"
          loading={users.loading && !users.data}
        />
        <StatCard
          label="Administrators"
          value={users.data ? String(users.data.filter((item) => item.role === 'admin').length) : '—'}
          icon={ShieldCheck}
          tone="warning"
          hint="Full configuration access"
          loading={users.loading && !users.data}
        />
        <StatCard
          label="Analysts"
          value={users.data ? String(users.data.filter((item) => item.role === 'analyst').length) : '—'}
          icon={Fingerprint}
          tone="cyan"
          hint="Operational response access"
          loading={users.loading && !users.data}
        />
        <StatCard
          label="Disabled"
          value={users.data ? String(users.data.filter((item) => !item.is_active).length) : '—'}
          icon={XCircle}
          tone="neutral"
          hint="Accounts that cannot sign in"
          loading={users.loading && !users.data}
        />
      </div>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 px-4 py-3.5">
          <SectionHeader
            title="User accounts"
            subtitle="Role assignment and account status. At least one active administrator is always enforced."
          />
          <div className="flex items-center gap-2">
            <IconButton label="Refresh users" icon={RefreshCw} onClick={users.refresh} />
            <Button
              variant="primary"
              size="sm"
              icon={UserPlus}
              onClick={() => {
                resetForm()
                setCreateError(null)
                setCreateOpen(true)
              }}
            >
              New user
            </Button>
          </div>
        </div>

        {users.loading && !users.data ? (
          <TableSkeleton rows={6} columns={6} />
        ) : users.error ? (
          <ErrorState message={users.error} onRetry={users.refresh} compact />
        ) : users.data?.length ? (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[920px]">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Last sign-in</th>
                  <th className="text-right">Active</th>
                </tr>
              </thead>
              <tbody>
                {users.data.map((item) => {
                  const self = item.id === currentUser?.id
                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-elevated text-[10px] font-semibold text-accent">
                            {item.full_name.charAt(0).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[11px] font-medium text-ink">
                              {item.full_name}
                              {self ? <span className="ml-1 text-[9px] text-accent">(you)</span> : null}
                            </p>
                            <p className="truncate font-mono text-[9px] text-muted">@{item.username}</p>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-[220px] truncate text-[11px] text-muted">{item.email}</td>
                      <td>
                        <Select
                          value={item.role}
                          disabled={busyId === item.id || self}
                          onChange={(event) => changeRole(item, event.target.value as Role)}
                          className="h-8 w-36 text-[11px]"
                          aria-label={`Role for ${item.full_name}`}
                        >
                          {(['admin', 'analyst', 'viewer'] as Role[]).map((role) => (
                            <option key={role} value={role}>{ROLE_META[role].label}</option>
                          ))}
                        </Select>
                      </td>
                      <td>
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.08em]',
                            item.is_active
                              ? 'border-success/25 bg-success/[0.07] text-success'
                              : 'border-line bg-elevated/60 text-muted',
                          )}
                        >
                          <span className={cn('h-1 w-1 rounded-full', item.is_active ? 'bg-success' : 'bg-muted')} />
                          {item.is_active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-[10px] text-muted">{formatDateTime(item.created_at)}</td>
                      <td className="whitespace-nowrap text-[10px] text-muted">
                        {item.last_login ? relativeTime(item.last_login) : 'Never'}
                      </td>
                      <td className="text-right">
                        <div className="flex justify-end">
                          <Toggle
                            checked={item.is_active}
                            disabled={busyId === item.id || self}
                            onChange={(checked) => changeActive(item, checked)}
                          />
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={UsersRound} title="No user accounts" description="Create the first analyst account." />
        )}
      </Panel>

      <DataNotice compact>
        Role changes take effect on the user's next request. Deactivated accounts cannot sign in, but their
        historical notes and audit records are retained. Password policy: at least 8 characters with a letter
        and a number.
      </DataNotice>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create user account"
        description="Administrators can create analysts, viewers or additional administrators."
        icon={UserPlus}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={creating} onClick={createUser}>Create account</Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Username" required hint="Lowercase letters, numbers, dot, dash or underscore.">
              <TextInput
                value={form.username}
                onChange={(event) => setForm((current) => ({ ...current, username: event.target.value }))}
                placeholder="analyst.name"
                className="font-mono"
                autoComplete="off"
              />
            </Field>
            <Field label="Full name" required>
              <TextInput
                value={form.full_name}
                onChange={(event) => setForm((current) => ({ ...current, full_name: event.target.value }))}
                placeholder="Security Analyst"
                autoComplete="off"
              />
            </Field>
          </div>
          <Field label="Email address" required>
            <TextInput
              type="email"
              value={form.email}
              onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
              placeholder="analyst@organization.local"
              autoComplete="off"
            />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Initial password" required hint="Share securely; require a change at first sign-in.">
              <TextInput
                type="password"
                value={form.password}
                onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
                autoComplete="new-password"
              />
            </Field>
            <Field label="Role" required>
              <Select
                value={form.role}
                onChange={(event) => setForm((current) => ({ ...current, role: event.target.value as Role }))}
              >
                {(['viewer', 'analyst', 'admin'] as Role[]).map((role) => (
                  <option key={role} value={role}>{ROLE_META[role].label}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="rounded-xl border border-line/70 bg-base/35 p-3">
            <Checkbox
              checked={form.confirmed}
              onChange={(checked) => setForm((current) => ({ ...current, confirmed: checked }))}
              label="I confirm this person is authorized to access CyberXecure and understand the acceptable-use policy."
            />
          </div>
          {createError ? (
            <p className="flex items-start gap-1.5 rounded-lg border border-critical/25 bg-critical/[0.07] px-3 py-2 text-[11px] text-[#FF9AAB]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {createError}
            </p>
          ) : null}
        </div>
      </Modal>
    </div>
  )
}

/* ------------------------------------------------------------------ About */

function AboutTab() {
  const appInfo = useApi('settings:app-info', () => api.appInfo(), { pollMs: 60000 })
  const health = useApi('settings:health', () => api.health(), { pollMs: 30000 })
  const info = appInfo.data
  const capture = info?.capture

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.3fr_1fr]">
      <div className="space-y-4">
        <Panel>
          <div className="flex items-start justify-between gap-3 border-b border-line/60 px-4 py-3.5">
            <SectionHeader title="Application" subtitle="Build and deployment information" />
            <span className="rounded-md border border-accent/25 bg-accent/[0.06] px-2 py-0.5 font-mono text-[10px] text-accent">
              v{info?.version ?? '1.0.0'}
            </span>
          </div>
          {appInfo.loading && !info ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="skeleton h-9 w-full" />
              ))}
            </div>
          ) : appInfo.error && !info ? (
            <ErrorState message={appInfo.error} onRetry={appInfo.refresh} compact />
          ) : info ? (
            <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
              <InfoTile label="Name" value={info.name} />
              <InfoTile label="Environment" value={titleCase(info.environment)} />
              <InfoTile label="Organization" value={info.organization} />
              <InfoTile label="API version" value={`v${info.version}`} />
              <InfoTile label="Database" value={health.data?.database ?? 'Checking…'} />
              <InfoTile label="API health" value={health.data?.status ?? 'Checking…'} />
            </div>
          ) : null}
        </Panel>

        <Panel>
          <div className="border-b border-line/60 px-4 py-3.5">
            <SectionHeader title="Runtime capabilities" subtitle="Detected by the backend at startup" />
          </div>
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
            <CapabilityTile
              icon={capture?.live_supported ? Wifi : WifiOff}
              label="Live packet capture"
              value={capture?.live_supported ? 'Supported' : 'Unavailable'}
              tone={capture?.live_supported ? 'success' : 'warning'}
              detail={capture?.capture_backend ?? 'Unknown backend'}
            />
            <CapabilityTile
              icon={ShieldCheck}
              label="Npcap provider"
              value={capture?.npcap_available ? 'Detected' : 'Not detected'}
              tone={capture?.npcap_available ? 'success' : 'warning'}
              detail="Required for live capture on Windows"
            />
            <CapabilityTile
              icon={Activity}
              label="Nmap scanner"
              value={info?.nmap_available ? 'Detected' : 'Python fallback'}
              tone={info?.nmap_available ? 'success' : 'cyan'}
              detail={info?.nmap_available ? 'Nmap TCP connect available' : 'Bounded TCP connect scanner'}
            />
            <CapabilityTile
              icon={Sparkles}
              label="AI explanation"
              value={info?.ai_configured ? 'Configured' : 'Local heuristic'}
              tone={info?.ai_configured ? 'success' : 'purple'}
              detail="Optional augmentation for indicator context"
            />
            <CapabilityTile
              icon={Database}
              label="External IP intelligence"
              value={info?.external_ip_intel_configured ? 'Configured' : 'Local only'}
              tone={info?.external_ip_intel_configured ? 'success' : 'neutral'}
              detail="No reputation data is guessed"
            />
            <CapabilityTile
              icon={MonitorCog}
              label="Realtime channel"
              value="Authenticated WebSocket"
              tone="cyan"
              detail="/ws/monitoring · token in first message"
            />
          </div>
        </Panel>

        <Panel className="p-4">
          <SectionHeader title="Scanner allowlist" subtitle="Networks the backend will evaluate" />
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(info?.scanner_allowlist ?? []).map((network) => (
              <span
                key={network}
                className="rounded-md border border-success/20 bg-success/[0.05] px-2 py-1 font-mono text-[10px] text-success"
              >
                {network}
              </span>
            ))}
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-muted">
            Public and non-allowlisted targets are rejected before any probe. The scanner requires an
            explicit authorization confirmation for every scan request.
          </p>
        </Panel>
      </div>

      <div className="space-y-4">
        <Panel className="p-4">
          <SectionHeader title="Privacy statement" subtitle="Data handling by design" />
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-success/20 bg-success/[0.04] px-3 py-2.5 text-[11px] leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
            <span>{info?.privacy ?? 'Only packet metadata is stored.'}</span>
          </div>
          <ul className="mt-3 space-y-2 text-[10px] leading-relaxed text-muted">
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-accent" />
              Stored: IP addresses, ports, protocol, flags, packet size, direction, timestamps and interface.
            </li>
            <li className="flex gap-2">
              <XCircle className="mt-0.5 h-3 w-3 shrink-0 text-critical/80" />
              Never stored: payload bytes, credentials, cookies, authentication tokens or file contents.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-accent" />
              Live and simulated records carry a permanent source label and are filtered separately.
            </li>
          </ul>
        </Panel>

        <Panel className="p-4">
          <SectionHeader title="Documentation" subtitle="Local API reference" />
          <div className="mt-3 space-y-2">
            <a
              href="/api/docs"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-lg border border-line/70 bg-base/25 px-3 py-2 text-[11px] text-muted transition hover:border-accent/30 hover:text-ink"
            >
              <span className="inline-flex items-center gap-2">
                <ExternalLink className="h-3.5 w-3.5 text-accent" /> Swagger UI
              </span>
              <span className="font-mono text-[9px] text-muted/60">/api/docs</span>
            </a>
            <a
              href="/api/redoc"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-lg border border-line/70 bg-base/25 px-3 py-2 text-[11px] text-muted transition hover:border-accent/30 hover:text-ink"
            >
              <span className="inline-flex items-center gap-2">
                <ExternalLink className="h-3.5 w-3.5 text-accent" /> ReDoc reference
              </span>
              <span className="font-mono text-[9px] text-muted/60">/api/redoc</span>
            </a>
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-muted/70">
            The API is authenticated with JWT bearer tokens. Administrative routes additionally require the
            Administrator role.
          </p>
        </Panel>

        <Panel className="p-4">
          <SectionHeader title="Responsible use" subtitle="Demonstration platform boundaries" />
          <p className="mt-2 text-[10px] leading-relaxed text-muted">
            CyberXecure is a SOC demonstration and learning platform. Detection rules generate indicators for
            analyst review; they do not confirm that an attack occurred. Only monitor and scan networks you
            own or have explicit written permission to assess.
          </p>
          <div className="mt-3 flex items-center justify-between border-t border-line/50 pt-3 text-[9px] text-muted/50">
            <span className="inline-flex items-center gap-1.5">
              <LockKeyhole className="h-2.5 w-2.5" /> Local-first deployment
            </span>
            <span className="font-mono">{info ? formatDateTime(info.generated_at) : ''}</span>
          </div>
        </Panel>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Bits */

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="max-w-[62%] truncate text-right text-ink/85">{value}</dd>
    </div>
  )
}

function Capability({ label, enabled }: { label: string; enabled: boolean }) {
  return (
    <li className="flex items-start gap-2">
      {enabled ? (
        <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-success" />
      ) : (
        <XCircle className="mt-0.5 h-3 w-3 shrink-0 text-muted/40" />
      )}
      <span className={enabled ? 'text-muted' : 'text-muted/50'}>{label}</span>
    </li>
  )
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line/60 bg-base/25 p-3">
      <p className="text-[9px] uppercase tracking-[0.12em] text-muted/70">{label}</p>
      <p className="mt-1 truncate text-[11px] text-ink/90">{value}</p>
    </div>
  )
}

function CapabilityTile({
  icon: Icon,
  label,
  value,
  detail,
  tone,
}: {
  icon: typeof Wifi
  label: string
  value: string
  detail: string
  tone: 'success' | 'warning' | 'cyan' | 'purple' | 'neutral'
}) {
  const tones = {
    success: 'border-success/25 bg-success/[0.06] text-success',
    warning: 'border-warning/25 bg-warning/[0.06] text-warning',
    cyan: 'border-cyan/25 bg-cyan/[0.06] text-cyan',
    purple: 'border-purple/25 bg-purple/[0.06] text-purple',
    neutral: 'border-line bg-elevated/50 text-muted',
  }
  return (
    <div className="rounded-xl border border-line/60 bg-base/25 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[9px] uppercase tracking-[0.12em] text-muted/70">{label}</p>
          <p className="mt-1 text-[11px] font-medium text-ink/90">{value}</p>
          <p className="mt-0.5 text-[9px] text-muted/70">{detail}</p>
        </div>
        <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border', tones[tone])}>
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
    </div>
  )
}
