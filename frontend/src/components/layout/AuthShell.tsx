import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  Fingerprint,
  Lock,
  Radar,
  ScanLine,
  Shield,
  ShieldCheck,
} from 'lucide-react'
import { BrandMark } from './Sidebar'

const FEATURES = [
  {
    icon: Activity,
    title: 'Real-time telemetry',
    description: 'Authenticated WebSocket stream for packet metadata, indicators and alerts.',
  },
  {
    icon: Fingerprint,
    title: 'Explainable detection',
    description: 'Sliding-window rules with confidence, evidence and analyst recommendations.',
  },
  {
    icon: Lock,
    title: 'Privacy by design',
    description: 'Payloads, credentials and authentication tokens are never captured or stored.',
  },
  {
    icon: ScanLine,
    title: 'Authorized scanning',
    description: 'Private ranges only, with an explicit authorization gate on every scan.',
  },
]

export function AuthShell({
  children,
  eyebrow,
  title,
  description,
  footer,
}: {
  children: ReactNode
  eyebrow: string
  title: string
  description: string
  footer?: ReactNode
}) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-base">
      <div className="pointer-events-none absolute inset-0 login-grid opacity-60" />
      <div className="pointer-events-none absolute -right-40 -top-40 h-[620px] w-[620px] rounded-full border border-accent/[0.07]" />
      <div className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full border border-accent/[0.09]" />
      <div className="pointer-events-none absolute -right-8 -top-8 h-[220px] w-[220px] rounded-full border border-accent/[0.12]" />
      <div className="pointer-events-none absolute bottom-[-160px] left-[-120px] h-[420px] w-[420px] rounded-full bg-purple/[0.06] blur-3xl" />

      <div className="relative mx-auto grid min-h-screen w-full max-w-6xl grid-cols-1 gap-10 px-5 py-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16 lg:py-12">
        <section className="hidden flex-col lg:flex">
          <BrandMark />
          <div className="mt-12 max-w-lg">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/[0.06] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-accent">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inset-0 animate-pulse-ring rounded-full bg-accent/70" />
                <span className="relative h-1.5 w-1.5 rounded-full bg-accent" />
              </span>
              Security operations platform
            </div>
            <h1 className="font-display text-[42px] font-semibold leading-[1.08] tracking-tight text-ink">
              See the signal.
              <br />
              <span className="bg-gradient-to-r from-accent via-[#5CC8FF] to-purple bg-clip-text text-transparent">
                Cut through the noise.
              </span>
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
              CyberXecure turns network metadata into an explainable security picture: live monitoring,
              rule-based threat indicators, alert triage, incident response and reporting — all local-first.
            </p>
          </div>

          <div className="mt-9 grid max-w-lg grid-cols-1 gap-3 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <div key={feature.title} className="panel flex items-start gap-3 p-3.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated/60 text-accent">
                  <feature.icon className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink">{feature.title}</p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-muted">{feature.description}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 flex items-center gap-5 text-[10px] text-muted/60">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3 w-3 text-success/80" /> Local SQLite
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Radar className="h-3 w-3 text-accent/80" /> Authorized networks
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Shield className="h-3 w-3 text-purple/80" /> Role-based access
            </span>
          </div>
        </section>

        <section className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <BrandMark />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success/[0.07] px-2 py-1 text-[9px] font-medium uppercase tracking-[0.12em] text-success">
              <span className="h-1.5 w-1.5 rounded-full bg-success" /> Online
            </span>
          </div>
          <div className="panel-strong relative overflow-hidden p-6 sm:p-7">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" />
            <p className="eyebrow">{eyebrow}</p>
            <h2 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-ink">{title}</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">{description}</p>
            <div className="mt-6">{children}</div>
          </div>
          {footer ? <div className="mt-5 text-center text-xs text-muted">{footer}</div> : null}
          <p className="mt-6 text-center text-[10px] leading-relaxed text-muted/50">
            Authorized use only. This platform stores packet metadata from networks you are permitted to
            monitor. Rule-based indicators are not confirmation of an attack.
          </p>
          <div className="mt-4 flex items-center justify-center gap-3 text-[9px] text-muted/40">
            <span>CyberXecure v1.0.0</span>
            <span>·</span>
            <Link to="/login" className="hover:text-muted">
              Security operations
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}
