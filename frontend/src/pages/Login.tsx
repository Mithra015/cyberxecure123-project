import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight, Eye, EyeOff, KeyRound, LockKeyhole, UserRound } from 'lucide-react'
import { AuthShell } from '../components/layout/AuthShell'
import { Button, Field, TextInput } from '../components/ui/primitives'
import { useAuth } from '../contexts/AuthContext'
import { errorMessage } from '../lib/utils'

export function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  if (user) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && from !== '/login' ? from : '/'} replace />
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const profile = await login(username.trim(), password)
      const from = (location.state as { from?: string } | null)?.from
      navigate(from && from !== '/login' ? from : '/', { replace: true })
      if (profile.role === 'viewer') {
        setError(null)
      }
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setLoading(false)
    }
  }

  const fillDemo = () => {
    setUsername('admin')
    setPassword('CyberGuard#2026')
    setError(null)
  }

  return (
    <AuthShell
      eyebrow="Secure access"
      title="Sign in to CyberXecure"
      description="Use your SOC account to access monitoring, detection, response and reporting."
      footer={
        <>
          No account yet?{' '}
          <Link to="/register" className="font-medium text-accent hover:underline">
            Create a viewer account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Username or email" required>
          <div className="relative">
            <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/70" />
            <TextInput
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="admin"
              autoComplete="username"
              autoFocus
              className="pl-9"
              required
            />
          </div>
        </Field>

        <Field label="Password" required>
          <div className="relative">
            <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/70" />
            <TextInput
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
              className="pl-9 pr-10"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted transition hover:text-ink"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </Field>

        {error ? (
          <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical/[0.07] px-3 py-2 text-[11px] text-[#FF9AAB]">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="leading-relaxed">{error}</span>
          </div>
        ) : null}

        <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading} iconRight={ArrowRight}>
          {loading ? 'Authenticating…' : 'Sign in'}
        </Button>
      </form>

      <div className="mt-5 rounded-xl border border-line/70 bg-base/40 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-3.5 w-3.5 text-accent" />
            <p className="text-[11px] font-medium text-ink">Demonstration administrator</p>
          </div>
          <button
            type="button"
            onClick={fillDemo}
            className="rounded-md border border-accent/25 bg-accent/[0.07] px-2 py-1 text-[10px] font-medium text-accent transition hover:bg-accent/15"
          >
            Fill credentials
          </button>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[10px]">
          <div className="rounded-lg bg-elevated/60 px-2 py-1.5">
            <span className="block text-[8px] uppercase tracking-[0.12em] text-muted/60">Username</span>
            <span className="text-ink/90">admin</span>
          </div>
          <div className="rounded-lg bg-elevated/60 px-2 py-1.5">
            <span className="block text-[8px] uppercase tracking-[0.12em] text-muted/60">Password</span>
            <span className="text-ink/90">CyberGuard#2026</span>
          </div>
        </div>
        <p className="mt-2 text-[9px] leading-relaxed text-muted/60">
          Change the seeded administrator password after first sign-in. Credentials are displayed only as a
          local demonstration aid.
        </p>
      </div>
    </AuthShell>
  )
}
