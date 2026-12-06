import type { ReactNode } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { DistributionItem, TrafficPoint } from '../../types/api'
import { CHART_COLORS } from '../../lib/constants'
import { cn, formatBytes, formatCompact, formatNumber, parseDate } from '../../lib/utils'
import { EmptyState, SectionHeader } from '../ui/primitives'

/* -------------------------------------------------------------- ChartCard */

export function ChartCard({
  title,
  subtitle,
  action,
  children,
  className,
  bodyClassName,
  height = 260,
  loading,
  empty,
  emptyMessage = 'No data is available for this range.',
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
  height?: number
  loading?: boolean
  empty?: boolean
  emptyMessage?: string
}) {
  return (
    <div className={cn('panel flex flex-col', className)}>
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <SectionHeader title={title} subtitle={subtitle} />
        {action}
      </div>
      <div className={cn('min-h-0 flex-1 px-2 pb-3 pt-2', bodyClassName)} style={{ height }}>
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <div className="w-full space-y-3 px-4">
              <div className="skeleton h-3 w-28" />
              <div className="skeleton h-[70%] w-full" />
            </div>
          </div>
        ) : empty ? (
          <EmptyState icon={undefined} title="Nothing to chart yet" description={emptyMessage} compact />
        ) : (
          children
        )}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- Tooltip */

function TooltipShell({ title, rows }: { title?: string; rows: Array<{ color: string; label: string; value: string }> }) {
  return (
    <div className="chart-tooltip">
      {title ? <p className="mb-1.5 text-[11px] font-medium text-white/70">{title}</p> : null}
      <div className="space-y-1">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-6">
            <span className="flex items-center gap-1.5 text-white/65">
              <span className="h-2 w-2 rounded-full" style={{ background: row.color }} />
              {row.label}
            </span>
            <span className="font-mono text-[11px] font-medium text-white">{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function timeLabel(value: string, withDate = false): string {
  const date = parseDate(value)
  if (!date) return value
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    ...(withDate ? { day: '2-digit', month: 'short' as const } : {}),
  })
}

/* -------------------------------------------------------- Traffic scatter */

export function TrafficAreaChart({
  series,
  height = 260,
  showInbound = true,
  showOutbound = true,
}: {
  series: TrafficPoint[]
  height?: number
  showInbound?: boolean
  showOutbound?: boolean
}) {
  const data = series.map((point) => ({
    ...point,
    label: timeLabel(point.timestamp, series.length > 200),
  }))
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 12, right: 12, left: -16, bottom: 0 }}>
        <defs>
          <linearGradient id="inboundGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#00D9FF" stopOpacity={0.32} />
            <stop offset="100%" stopColor="#00D9FF" stopOpacity={0.01} />
          </linearGradient>
          <linearGradient id="outboundGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.26} />
            <stop offset="100%" stopColor="#8B5CF6" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(139,155,180,0.10)" />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          minTickGap={36}
          tick={{ fill: '#8B9BB4', fontSize: 10 }}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          tick={{ fill: '#8B9BB4', fontSize: 10 }}
          tickFormatter={(value: number) => formatCompact(value)}
          width={58}
        />
        <Tooltip
          content={({ active, payload, label }: any) => {
            if (!active || !payload?.length) return null
            return (
              <TooltipShell
                title={String(label)}
                rows={payload.map((entry: any) => ({
                  color: entry.color,
                  label: entry.name,
                  value: formatBytes(entry.value),
                }))}
              />
            )
          }}
        />
        {showInbound ? (
          <Area
            type="monotone"
            dataKey="inbound_bytes"
            name="Inbound"
            stroke="#00D9FF"
            strokeWidth={1.8}
            fill="url(#inboundGradient)"
            dot={false}
            activeDot={{ r: 3, strokeWidth: 0 }}
            isAnimationActive={false}
          />
        ) : null}
        {showOutbound ? (
          <Area
            type="monotone"
            dataKey="outbound_bytes"
            name="Outbound"
            stroke="#8B5CF6"
            strokeWidth={1.8}
            fill="url(#outboundGradient)"
            dot={false}
            activeDot={{ r: 3, strokeWidth: 0 }}
            isAnimationActive={false}
          />
        ) : null}
      </AreaChart>
    </ResponsiveContainer>
  )
}

/* ------------------------------------------------------- Simple count area */

export function CountAreaChart({
  data,
  dataKey,
  color = '#00D9FF',
  height = 220,
  labelFormatter,
  name = 'Indicators',
}: {
  data: Array<Record<string, unknown>>
  dataKey: string
  color?: string
  height?: number
  labelFormatter?: (value: string) => string
  name?: string
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 12, right: 12, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id={`gradient-${dataKey}-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.3} />
            <stop offset="100%" stopColor={color} stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(139,155,180,0.10)" />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          minTickGap={24}
          tick={{ fill: '#8B9BB4', fontSize: 10 }}
          tickFormatter={(value: string) =>
            labelFormatter ? labelFormatter(value) : timeLabel(value, true)
          }
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          tick={{ fill: '#8B9BB4', fontSize: 10 }}
          allowDecimals={false}
          width={36}
        />
        <Tooltip
          content={({ active, payload, label }: any) => {
            if (!active || !payload?.length) return null
            return (
              <TooltipShell
                title={String(label)}
                rows={[{ color, label: name, value: formatNumber(payload[0].value) }]}
              />
            )
          }}
        />
        <Area
          type="monotone"
          dataKey={dataKey}
          name={name}
          stroke={color}
          strokeWidth={1.8}
          fill={`url(#gradient-${dataKey}-${color.replace('#', '')})`}
          dot={false}
          activeDot={{ r: 3, strokeWidth: 0 }}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

/* ------------------------------------------------------------ Donut chart */

export function DonutChart({
  data,
  height = 210,
  centerLabel,
  centerValue,
  colors = CHART_COLORS,
  innerRadius = 58,
  outerRadius = 82,
}: {
  data: DistributionItem[]
  height?: number
  centerLabel?: string
  centerValue?: string | number
  colors?: string[]
  innerRadius?: number
  outerRadius?: number
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0)
  return (
    <div className="relative flex items-center justify-center" style={{ height }}>
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius={innerRadius}
            outerRadius={outerRadius}
            paddingAngle={2}
            stroke="none"
            isAnimationActive={false}
          >
            {data.map((entry, index) => (
              <Cell key={entry.name} fill={colors[index % colors.length]} />
            ))}
          </Pie>
          <Tooltip
            content={({ active, payload }: any) => {
              if (!active || !payload?.length) return null
              const item = payload[0]
              return (
                <TooltipShell
                  rows={[
                    {
                      color: item.payload.fill ?? item.color,
                      label: item.name,
                      value: `${formatNumber(item.value)} (${total ? ((item.value / total) * 100).toFixed(0) : 0}%)`,
                    },
                  ]}
                />
              )
            }}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-xl font-semibold text-ink">{centerValue ?? total}</span>
        <span className="mt-0.5 text-[10px] uppercase tracking-[0.14em] text-muted">
          {centerLabel ?? 'Total'}
        </span>
      </div>
    </div>
  )
}

export function ChartLegend({
  items,
  className,
}: {
  items: Array<{ name: string; color: string; value?: number | string }>
  className?: string
}) {
  return (
    <div className={cn('flex flex-wrap gap-x-4 gap-y-1.5', className)}>
      {items.map((item) => (
        <span key={item.name} className="inline-flex items-center gap-1.5 text-[11px] text-muted">
          <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
          <span className="text-ink/80">{item.name}</span>
          {item.value !== undefined ? (
            <span className="font-mono tabular-nums text-muted/80">{item.value}</span>
          ) : null}
        </span>
      ))}
    </div>
  )
}

/* ---------------------------------------------------------------- Bar list */

export function BarList({
  items,
  total,
  color = '#00D9FF',
  emptyLabel = 'No data in range',
  valueFormatter = formatNumber,
  maxItems = 6,
}: {
  items: DistributionItem[]
  total?: number
  color?: string
  emptyLabel?: string
  valueFormatter?: (value: number) => string
  maxItems?: number
}) {
  const visible = items.filter((item) => item.value > 0).slice(0, maxItems)
  const max = Math.max(1, ...visible.map((item) => item.value))
  const sum = total ?? visible.reduce((accumulator, item) => accumulator + item.value, 0)
  if (!visible.length) {
    return <p className="px-1 py-6 text-center text-xs text-muted">{emptyLabel}</p>
  }
  return (
    <div className="space-y-3">
      {visible.map((item) => (
        <div key={item.name}>
          <div className="mb-1 flex items-center justify-between gap-3 text-[11px]">
            <span className="truncate text-ink/85">{item.name}</span>
            <span className="shrink-0 tabular-nums text-muted">
              {valueFormatter(item.value)}
              {sum ? <span className="ml-1 text-muted/60">{((item.value / sum) * 100).toFixed(0)}%</span> : null}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-line/45">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${(item.value / max) * 100}%`, background: color }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------ Protocol bar */

export function ProtocolBarChart({
  data,
  height = 220,
  color = '#2585FF',
}: {
  data: DistributionItem[]
  height?: number
  color?: string
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 12, right: 8, left: -22, bottom: 0 }} barCategoryGap="28%">
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(139,155,180,0.10)" />
        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#8B9BB4', fontSize: 10 }} />
        <YAxis
          tickLine={false}
          axisLine={false}
          tick={{ fill: '#8B9BB4', fontSize: 10 }}
          tickFormatter={(value: number) => formatCompact(value)}
          width={44}
        />
        <Tooltip
          cursor={{ fill: 'rgba(139,155,180,0.05)' }}
          content={({ active, payload, label }: any) => {
            if (!active || !payload?.length) return null
            return (
              <TooltipShell
                title={String(label)}
                rows={[{ color, label: 'Packets', value: formatNumber(payload[0].value) }]}
              />
            )
          }}
        />
        <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} maxBarSize={38} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  )
}

/* ------------------------------------------------------------------ Gauge */

export function ScoreGauge({
  score,
  label = 'Security posture',
  size = 168,
}: {
  score: number | null
  label?: string
  size?: number
}) {
  const value = score ?? 0
  const radius = (size - 18) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - Math.min(100, Math.max(0, value)) / 100)
  const color = value >= 80 ? '#00D68F' : value >= 60 ? '#FFB547' : '#FF4560'
  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(139,155,180,0.12)"
            strokeWidth={9}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={score === null ? '#64748B' : color}
            strokeWidth={9}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 700ms ease' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-3xl font-semibold text-ink">
            {score === null ? '—' : Math.round(value)}
          </span>
          <span className="text-[10px] uppercase tracking-[0.16em] text-muted">/ 100</span>
        </div>
      </div>
      <p className="mt-1 text-[11px] text-muted">{label}</p>
    </div>
  )
}
