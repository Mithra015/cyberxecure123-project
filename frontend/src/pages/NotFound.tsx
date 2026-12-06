import { Link } from 'react-router-dom'
import { ArrowLeft, Home, Search, ShieldQuestion } from 'lucide-react'
import { Panel } from '../components/ui/primitives'
import { useAuth } from '../contexts/AuthContext'

export function NotFoundPage() {
  const { user } = useAuth()

  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <Panel strong className="relative w-full max-w-xl overflow-hidden p-7 text-center">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" />
        <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full border border-accent/[0.08]" />
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/20 bg-accent/[0.07] text-accent shadow-glow">
          <ShieldQuestion className="h-7 w-7" />
        </div>
        <p className="eyebrow mt-4">404 · Unknown route</p>
        <h1 className="mt-1.5 font-display text-2xl font-semibold text-ink">This area is not charted</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
          The page you requested does not exist in CyberXecure. It may have been moved, or the link may be
          incomplete.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link
            to="/"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-[#04121C] transition hover:brightness-110"
          >
            <Home className="h-4 w-4" /> Return to overview
          </Link>
          <Link
            to="/alerts"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-elevated/70 px-4 text-sm text-ink transition hover:border-accent/30"
          >
            <Search className="h-4 w-4" /> Open alert queue
          </Link>
          <button
            type="button"
            onClick={() => window.history.back()}
            className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm text-muted transition hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" /> Go back
          </button>
        </div>
        <p className="mt-5 text-[10px] text-muted/50">
          {user ? `Signed in as ${user.full_name} · ${user.role}` : 'CyberXecure security operations'}
        </p>
      </Panel>
    </div>
  )
}
