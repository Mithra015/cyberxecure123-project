import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RefreshCw, ShieldCheck } from 'lucide-react'

interface ErrorBoundaryState {
  error: Error | null
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Keep diagnostics in the browser console only; never persist payload-like data.
    console.error('CyberXecure render error', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children

    return (
      <div className="flex min-h-screen items-center justify-center bg-base px-4">
        <div className="panel-strong w-full max-w-lg p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-critical/25 bg-critical/10 text-critical">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-xl font-semibold text-ink">The interface hit an error</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            A client-side exception interrupted rendering. Your stored data is unaffected. Reload the
            application to continue; if the problem repeats, check the browser console for the failing view.
          </p>
          <p className="mt-3 rounded-lg border border-line/60 bg-base/40 px-3 py-2 text-left font-mono text-[10px] text-muted">
            {this.state.error.message || 'Unknown rendering error'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-[#04121C] transition hover:brightness-110"
            >
              <RefreshCw className="h-4 w-4" /> Reload application
            </button>
            <a
              href="/"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-elevated/70 px-4 text-sm text-ink transition hover:border-accent/30"
            >
              <ShieldCheck className="h-4 w-4" /> Return to overview
            </a>
          </div>
        </div>
      </div>
    )
  }
}
