import {
  forwardRef,
  useEffect,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '../../lib/utils'

/* ------------------------------------------------------------------ Button */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'outline'
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon'

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-[#04121C] font-semibold shadow-[0_8px_30px_rgb(var(--accent)/0.22)] hover:brightness-110 active:brightness-95',
  secondary:
    'border border-line bg-elevated/70 text-ink hover:border-accent/30 hover:bg-elevated',
  ghost: 'text-muted hover:bg-elevated/70 hover:text-ink',
  danger: 'border border-critical/30 bg-critical/10 text-[#FF8A9C] hover:bg-critical/20',
  success: 'border border-success/30 bg-success/10 text-success hover:bg-success/20',
  outline: 'border border-accent/35 bg-transparent text-accent hover:bg-accent/10',
}

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'h-8 gap-1.5 rounded-lg px-2.5 text-xs',
  md: 'h-10 gap-2 rounded-xl px-3.5 text-sm',
  lg: 'h-11 gap-2 rounded-xl px-5 text-sm',
  icon: 'h-9 w-9 rounded-xl',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  icon?: LucideIcon
  iconRight?: LucideIcon
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant = 'secondary',
    size = 'md',
    loading = false,
    icon: Icon,
    iconRight: IconRight,
    disabled,
    children,
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cn(
        'inline-flex shrink-0 items-center justify-center whitespace-nowrap font-medium transition duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent/70 disabled:pointer-events-none disabled:opacity-50',
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : Icon ? (
        <Icon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      ) : null}
      {children}
      {IconRight ? <IconRight className="h-4 w-4 opacity-70" /> : null}
    </button>
  )
})

export function IconButton({
  label,
  icon: Icon,
  className,
  size = 'md',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string
  icon: LucideIcon
  size?: 'sm' | 'md'
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex items-center justify-center rounded-lg border border-line/80 bg-elevated/50 text-muted transition hover:border-accent/30 hover:text-accent',
        size === 'sm' ? 'h-7 w-7' : 'h-9 w-9',
        className,
      )}
      {...props}
    >
      <Icon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
    </button>
  )
}

/* ------------------------------------------------------------------- Panel */

export function Panel({
  className,
  children,
  strong,
}: {
  className?: string
  children: ReactNode
  strong?: boolean
}) {
  return (
    <div className={cn(strong ? 'panel-strong' : 'panel', className)}>{children}</div>
  )
}

/* -------------------------------------------------------------- PageHeader */

export function PageHeader({
  eyebrow,
  title,
  description,
  icon: Icon,
  actions,
  children,
}: {
  eyebrow?: string
  title: string
  description?: string
  icon?: LucideIcon
  actions?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="flex min-w-0 items-start gap-3.5">
        {Icon ? (
          <div className="mt-0.5 hidden h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-accent/20 bg-accent/[0.07] text-accent shadow-glow sm:flex">
            <Icon className="h-5 w-5" />
          </div>
        ) : null}
        <div className="min-w-0">
          {eyebrow ? <p className="eyebrow mb-1.5">{eyebrow}</p> : null}
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">
            {title}
          </h1>
          {description ? (
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">{description}</p>
          ) : null}
          {children}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export function SectionHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <h2 className="font-display text-[15px] font-semibold text-ink">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-xs leading-relaxed text-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  )
}

/* ---------------------------------------------------------------- StatCard */

type StatTone = 'accent' | 'cyan' | 'purple' | 'success' | 'warning' | 'critical' | 'neutral'

const statTones: Record<StatTone, { icon: string; value: string; bar: string }> = {
  accent: { icon: 'border-accent/20 bg-accent/[0.07] text-accent', value: 'text-ink', bar: 'bg-accent' },
  cyan: { icon: 'border-cyan/20 bg-cyan/[0.07] text-cyan', value: 'text-ink', bar: 'bg-cyan' },
  purple: { icon: 'border-purple/25 bg-purple/[0.08] text-purple', value: 'text-ink', bar: 'bg-purple' },
  success: { icon: 'border-success/25 bg-success/[0.08] text-success', value: 'text-ink', bar: 'bg-success' },
  warning: { icon: 'border-warning/25 bg-warning/[0.08] text-warning', value: 'text-ink', bar: 'bg-warning' },
  critical: { icon: 'border-critical/25 bg-critical/[0.08] text-critical', value: 'text-ink', bar: 'bg-critical' },
  neutral: { icon: 'border-line bg-elevated/60 text-muted', value: 'text-ink', bar: 'bg-muted' },
}

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = 'accent',
  trend,
  footer,
  loading,
}: {
  label: string
  value: ReactNode
  icon?: LucideIcon
  hint?: ReactNode
  tone?: StatTone
  trend?: { value: number | null; label?: string } | null
  footer?: ReactNode
  loading?: boolean
}) {
  const meta = statTones[tone]
  return (
    <div className="panel panel-hover group relative overflow-hidden p-4">
      <div className={cn('absolute inset-x-0 top-0 h-px opacity-60', meta.bar)} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">{label}</p>
          {loading ? (
            <div className="skeleton mt-2 h-8 w-24" />
          ) : (
            <p className={cn('mt-1.5 font-display text-[26px] font-semibold leading-none tracking-tight', meta.value)}>
              {value}
            </p>
          )}
          {hint ? <div className="mt-2 text-[11px] leading-snug text-muted">{hint}</div> : null}
        </div>
        {Icon ? (
          <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border', meta.icon)}>
            <Icon className="h-4 w-4" />
          </div>
        ) : null}
      </div>
      {trend ? (
        <div className="mt-2.5 flex items-center gap-1.5 text-[11px]">
          <span
            className={cn(
              'font-medium',
              trend.value === null
                ? 'text-muted'
                : trend.value > 0
                  ? 'text-[#FF8A9C]'
                  : trend.value < 0
                    ? 'text-success'
                    : 'text-muted',
            )}
          >
            {trend.value === null
              ? 'no baseline'
              : `${trend.value > 0 ? '↑' : trend.value < 0 ? '↓' : '→'} ${Math.abs(trend.value).toFixed(1)}%`}
          </span>
          <span className="text-muted/70">{trend.label ?? 'vs previous period'}</span>
        </div>
      ) : null}
      {footer ? <div className="mt-3 border-t border-line/50 pt-2.5">{footer}</div> : null}
    </div>
  )
}

/* ---------------------------------------------------------------- Controls */

export function Field({
  label,
  hint,
  error,
  required,
  children,
  className,
}: {
  label?: string
  hint?: string
  error?: string | null
  required?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <label className={cn('block', className)}>
      {label ? (
        <span className="label">
          {label}
          {required ? <span className="ml-0.5 text-critical">*</span> : null}
        </span>
      ) : null}
      {children}
      {error ? <span className="mt-1 block text-[11px] text-[#FF8A9C]">{error}</span> : hint ? (
        <span className="mt-1 block text-[11px] leading-snug text-muted/80">{hint}</span>
      ) : null}
    </label>
  )
}

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function TextInput({ className, ...props }, ref) {
    return <input ref={ref} className={cn('input', className)} {...props} />
  },
)

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function TextArea({ className, ...props }, ref) {
    return <textarea ref={ref} className={cn('textarea', className)} {...props} />
  },
)

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...props }, ref) {
    return (
      <select ref={ref} className={cn('select', className)} {...props}>
        {children}
      </select>
    )
  },
)

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  className,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/80" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="input pl-9"
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange('')}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label?: string
  description?: string
  disabled?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      {label || description ? (
        <div className="min-w-0">
          {label ? <p className="text-sm font-medium text-ink">{label}</p> : null}
          {description ? <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p> : null}
        </div>
      ) : null}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label ?? 'Toggle'}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition disabled:opacity-50',
          checked ? 'border-accent/40 bg-accent/25' : 'border-line bg-elevated',
        )}
      >
        <span
          className={cn(
            'inline-block h-4 w-4 rounded-full transition-transform',
            checked ? 'translate-x-[22px] bg-accent' : 'translate-x-[3px] bg-muted',
          )}
        />
      </button>
    </div>
  )
}

export function Checkbox({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: ReactNode
  disabled?: boolean
}) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-2.5 text-sm text-ink', disabled && 'cursor-not-allowed opacity-60')}>
      <span
        className={cn(
          'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition',
          checked ? 'border-accent bg-accent text-[#04121C]' : 'border-line bg-base/60',
        )}
      >
        {checked ? <Check className="h-3 w-3 stroke-[3]" /> : null}
      </span>
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="leading-snug text-muted">{label}</span>
    </label>
  )
}

/* -------------------------------------------------------- SegmentedControl */

export interface SegmentOption<T extends string> {
  value: T
  label: string
  icon?: LucideIcon
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  className,
}: {
  options: Array<SegmentOption<T>>
  value: T
  onChange: (value: T) => void
  size?: 'sm' | 'md'
  className?: string
}) {
  return (
    <div
      className={cn(
        'inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-line bg-base/50 p-0.5 scrollbar-none',
        className,
      )}
      role="tablist"
    >
      {options.map((option) => {
        const Icon = option.icon
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-[9px] font-medium transition',
              size === 'sm' ? 'h-7 px-2.5 text-[11px]' : 'h-8 px-3 text-xs',
              active
                ? 'bg-elevated text-ink shadow-sm ring-1 ring-line/80'
                : 'text-muted hover:text-ink',
            )}
          >
            {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------- Modal */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  icon: Icon,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
  icon?: LucideIcon
}) {
  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', handler)
    }
  }, [open, onClose])

  if (!open) return null

  const widths = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-3xl',
    xl: 'max-w-5xl',
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
        className="absolute inset-0 bg-[#03060D]/75 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'relative z-10 flex max-h-[92vh] w-full animate-fade-up flex-col overflow-hidden rounded-t-2xl border border-line bg-[#0B1424] shadow-2xl sm:rounded-2xl',
          widths[size],
        )}
      >
        <div className="flex items-start gap-3 border-b border-line/70 px-5 py-4">
          {Icon ? (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent/20 bg-accent/[0.07] text-accent">
              <Icon className="h-4 w-4" />
            </div>
          ) : null}
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
            {description ? <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-muted transition hover:bg-elevated hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line/70 bg-base/30 px-5 py-3.5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------- Empty/Error */

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  compact,
}: {
  icon?: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  compact?: boolean
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'px-4 py-8' : 'px-6 py-14')}>
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-line bg-elevated/60 text-muted/80">
        <Icon className="h-5 w-5" />
      </div>
      <p className="text-sm font-medium text-ink">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export function ErrorState({
  message,
  onRetry,
  compact,
}: {
  message: string
  onRetry?: () => void
  compact?: boolean
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 text-center', compact ? 'py-8' : 'py-14')}>
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-critical/25 bg-critical/10 text-critical">
        <AlertCircle className="h-5 w-5" />
      </div>
      <p className="text-sm font-medium text-ink">Unable to load data</p>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-muted">{message}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" icon={RefreshCw} onClick={onRetry} className="mt-4">
          Try again
        </Button>
      ) : null}
    </div>
  )
}

export function TableSkeleton({ rows = 6, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={rowIndex} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }).map((__, cellIndex) => (
            <div
              key={cellIndex}
              className="skeleton h-4"
              style={{ width: `${55 + ((rowIndex + cellIndex) % 4) * 12}%` }}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

export function InlineLoading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-xs text-muted">
      <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
      {label}
    </div>
  )
}

/* ------------------------------------------------------------- Pagination */

export function Pagination({
  total,
  limit,
  offset,
  onChange,
}: {
  total: number
  limit: number
  offset: number
  onChange: (offset: number) => void
}) {
  if (total <= limit && offset === 0) {
    return (
      <div className="flex items-center justify-between border-t border-line/60 px-4 py-3 text-[11px] text-muted">
        <span>{total.toLocaleString()} record{total === 1 ? '' : 's'}</span>
      </div>
    )
  }
  const start = total === 0 ? 0 : offset + 1
  const end = Math.min(offset + limit, total)
  const page = Math.floor(offset / limit) + 1
  const pages = Math.max(1, Math.ceil(total / limit))
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 px-4 py-3 text-[11px] text-muted">
      <span>
        Showing <span className="text-ink">{start.toLocaleString()}–{end.toLocaleString()}</span> of{' '}
        {total.toLocaleString()}
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label="Previous page"
          disabled={offset === 0}
          onClick={() => onChange(Math.max(0, offset - limit))}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </Button>
        <span className="px-1 tabular-nums text-ink">
          {page} / {pages}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label="Next page"
          disabled={end >= total}
          onClick={() => onChange(offset + limit)}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ Data notice */

export function DataNotice({
  children,
  className,
  compact,
}: {
  children?: ReactNode
  className?: string
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-2.5 rounded-xl border border-line/70 bg-base/35 text-muted',
        compact ? 'px-3 py-2 text-[11px]' : 'px-3.5 py-2.5 text-xs',
        className,
      )}
    >
      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent/80" />
      <p className="leading-relaxed">
        {children ?? (
          <>
            Rule-based indicators are <span className="text-ink/90">not confirmed attacks</span>. Only
            packet metadata is stored; payloads, credentials and tokens are never captured. Live and
            simulated data are always labelled separately.
          </>
        )}
      </p>
    </div>
  )
}

/* -------------------------------------------------------------- Progress */

export function ProgressBar({
  value,
  tone = 'accent',
  className,
}: {
  value: number
  tone?: 'accent' | 'success' | 'warning' | 'critical' | 'purple'
  className?: string
}) {
  const tones = {
    accent: 'bg-accent',
    success: 'bg-success',
    warning: 'bg-warning',
    critical: 'bg-critical',
    purple: 'bg-purple',
  }
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-line/60', className)}>
      <div
        className={cn('h-full rounded-full transition-all duration-500', tones[tone])}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  )
}
