import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { AuthShell } from '../components/layout/AuthShell'
import { Button, Checkbox, Field, TextInput } from '../components/ui/primitives'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import { errorMessage } from '../lib/utils'

const rules = [
  { label: 'At least 8 characters', test: (value: string) => value.length >= 8 },
  { label: 'Contains a letter', test: (value: string) => /[A-Za-z]/.test(value) },
  { label: 'Contains a number', test: (value: string) => /\d/.test(value) },
  { label: 'Contains a symbol', test: (value: string) => /[^A-Za-z0-9]/.test(value) },
]

export function RegisterPage() {
  const { user, register } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [form, setForm] = useState({
    username: '',
    full_name: '',
    email: '',
    password: '',
    confirm: '',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  if (user) return <Navigate to="/" replace />

  const update = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (form.password !== form.confirm) {
      setError('The passwords do not match.')
      return
    }
    if (!accepted) {
      setError('Confirm that you are authorized to use this platform.')
      return
    }
    setLoading(true)
    try {
      await register({
        username: form.username.trim(),
        email: form.email.trim(),
        full_name: form.full_name.trim(),
        password: form.password,
      })
      toast.success('Account created', 'You are signed in with the Viewer role.')
      navigate('/', { replace: true })
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setLoading(false)
    }
  }

  const strength = rules.filter((rule) => rule.test(form.password)).length

  return (
    <AuthShell
      eyebrow="New account"
      title="Create a viewer account"
      description="Viewer accounts are read-only by default. An administrator can upgrade your role to Security Analyst."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-accent hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-3.5" noValidate>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Field label="Username" required hint="Letters, numbers, dot, dash or underscore.">
            <div className="relative">
              <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/70" />
              <TextInput
                value={form.username}
                onChange={(event) => update('username', event.target.value)}
                placeholder="analyst.name"
                autoComplete="username"
                className="pl-9"
                pattern="[A-Za-z0-9_.\-]+"
                minLength={3}
                required
              />
            </div>
          </Field>
          <Field label="Full name" required>
            <TextInput
              value={form.full_name}
              onChange={(event) => update('full_name', event.target.value)}
              placeholder="Jane Doe"
              autoComplete="name"
              minLength={2}
              required
            />
          </Field>
        </div>

        <Field label="Email address" required>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/70" />
            <TextInput
              type="email"
              value={form.email}
              onChange={(event) => update('email', event.target.value)}
              placeholder="you@organization.local"
              autoComplete="email"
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
              value={form.password}
              onChange={(event) => update('password', event.target.value)}
              placeholder="Create a strong password"
              autoComplete="new-password"
              className="pl-9 pr-10"
              minLength={8}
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

        <div className="grid grid-cols-2 gap-1.5">
          {rules.map((rule) => {
            const passed = rule.test(form.password)
            return (
              <span
                key={rule.label}
                className={passed ? 'flex items-center gap-1.5 text-[10px] text-success' : 'flex items-center gap-1.5 text-[10px] text-muted/70'}
              >
                <CheckCircle2 className={passed ? 'h-3 w-3' : 'h-3 w-3 opacity-40'} />
                {rule.label}
              </span>
            )
          })}
        </div>
        <div className="flex items-center gap-2">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-line/60">
            <div
              className={
                strength >= 4
                  ? 'h-full bg-success transition-all'
                  : strength === 3
                    ? 'h-full bg-warning transition-all'
                    : 'h-full bg-critical transition-all'
              }
              style={{ width: `${(strength / rules.length) * 100}%` }}
            />
          </div>
          <span className="text-[9px] uppercase tracking-[0.1em] text-muted">
            {strength >= 4 ? 'Strong' : strength === 3 ? 'Fair' : 'Weak'}
          </span>
        </div>

        <Field label="Confirm password" required>
          <TextInput
            type={showPassword ? 'text' : 'password'}
            value={form.confirm}
            onChange={(event) => update('confirm', event.target.value)}
            placeholder="Repeat your password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </Field>

        <div className="rounded-xl border border-line/70 bg-base/35 p-3">
          <Checkbox
            checked={accepted}
            onChange={setAccepted}
            label={
              <>
                I confirm that I am authorized to monitor and assess the networks configured for this
                platform, and that I will not use it against systems without permission.
              </>
            }
          />
        </div>

        {error ? (
          <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical/[0.07] px-3 py-2 text-[11px] text-[#FF9AAB]">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="leading-relaxed">{error}</span>
          </div>
        ) : null}

        <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading} iconRight={ArrowRight}>
          Create account
        </Button>

        <p className="flex items-start gap-1.5 text-[9px] leading-relaxed text-muted/60">
          <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-accent/70" />
          New accounts receive read-only Viewer access. No data is shared outside this deployment.
        </p>
      </form>
    </AuthShell>
  )
}
