import {
  useId,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react"
import { useTranslation } from "react-i18next"
import { cn } from "cn"
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"
import {
  ArrowUpRightIcon,
  LoaderCircleIcon,
  ShieldAlertIcon,
  TriangleAlertIcon,
} from "lucide-react"
import type { DailyCountSeries } from "@tenaro/contracts/statistics"
import { Button } from "../components/button"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "../components/chart"

export function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="@container/dashboard mx-auto w-full max-w-[1600px] [&_[data-slot=page-content]]:flex [&_[data-slot=page-content]]:flex-col [&_[data-slot=page-content]]:gap-5 [&_[data-slot=page-content]>*]:my-0 [&_[data-slot=page-header]]:motion-safe:animate-dashboard-enter [&_[data-slot=page-header]>div]:flex-row [&_[data-slot=page-header]>div]:items-center [&_[data-slot=page-header]>div]:gap-3 [&_[data-slot=page-top]]:pb-0">
      {children}
    </div>
  )
}

export function DashboardWelcome({
  title,
  context,
  date,
}: {
  title: string
  context: string
  date: string
}) {
  return (
    <div className="group/welcome relative isolate flex min-h-32 items-center overflow-hidden rounded-2xl bg-[#102238] px-7 py-5 text-[#f4f8ff] shadow-sm before:absolute before:-inset-24 before:-z-10 before:bg-[radial-gradient(ellipse_at_70%_60%,#22628b80,transparent_65%)] after:absolute after:inset-0 after:-z-10 after:bg-[radial-gradient(#ffffff12_0.75px,transparent_0.75px)] after:mask-[linear-gradient(to_right,transparent_20%,black)] after:bg-size-[19px_19px] motion-safe:animate-dashboard-welcome motion-safe:before:animate-dashboard-glow @max-[38rem]/dashboard:min-h-28 @max-[38rem]/dashboard:px-5 before:rtl:-scale-x-100">
      <div className="relative z-10 max-w-[calc(100%_-_5rem)] min-w-0 flex-1 @min-[48rem]/dashboard:max-w-[calc(100%_-_14rem)]">
        <span className="inline-flex items-center gap-2 text-[11px] font-medium tracking-wider text-[#afc9e2]">
          <span className="size-1.5 rounded-full bg-[#7cc7ef] shadow-[0_0_12px_#7cc7ef50]" />
          {context}
        </span>
        <h2 className="mt-2 mb-1.5 font-heading text-[clamp(1.35rem,2.2vw,1.875rem)] leading-snug font-medium tracking-tight wrap-anywhere motion-safe:animate-dashboard-enter motion-safe:[animation-delay:80ms]">
          {title}
        </h2>
        <p className="text-xs leading-relaxed text-[#afc3d6] motion-safe:animate-dashboard-enter motion-safe:[animation-delay:140ms]">
          {date}
        </p>
      </div>
      <div
        className="absolute -end-14 top-1/2 size-44 -translate-y-1/2 opacity-60 @min-[48rem]/dashboard:end-[7%] @min-[48rem]/dashboard:opacity-100"
        aria-hidden="true"
      >
        <div className="absolute inset-0 rounded-full border border-dashed border-[#9cd2f31b] motion-safe:animate-dashboard-orbit" />
        <div className="absolute inset-5 -rotate-25 rounded-full border border-[#9cd2f32b] border-s-[#78bde29c] border-b-[#78bde26b] transition-transform duration-900 ease-dashboard motion-safe:animate-dashboard-orbit motion-safe:[animation-delay:100ms] motion-safe:group-hover/welcome:rotate-35" />
        <div className="absolute inset-10 rounded-full border border-[#add5ed36] motion-safe:animate-dashboard-orbit motion-safe:[animation-delay:180ms]" />
        <div className="absolute inset-15 grid -rotate-10 place-items-center rounded-2xl border border-[#b2dafa28] bg-[#a7d8fa12] text-[#b3def4] shadow-[0_10px_40px_-18px_#71c3ff66] transition-transform duration-600 ease-dashboard motion-safe:animate-dashboard-core motion-safe:group-hover/welcome:-translate-y-0.5 motion-safe:group-hover/welcome:rotate-0">
          <ArrowUpRightIcon className="size-6 stroke-[1.4]" />
        </div>
        <span className="absolute start-4 top-7 size-2 rounded-full border-2 border-[#102238] bg-[#8dd1ee] shadow-[0_0_15px_#7ac9fb50] motion-safe:animate-dashboard-enter motion-safe:[animation-delay:280ms]" />
      </div>
    </div>
  )
}

export function DashboardMetric({
  title,
  description,
  icon,
  action,
  children,
}: {
  title: string
  description: string
  icon: ReactNode
  action: ReactNode
  children: ReactNode
}) {
  const id = useId()
  return (
    <section
      className="group/metric relative flex min-w-0 flex-col border-s p-5 transition-colors first:border-s-0 hover:bg-primary/3 motion-safe:animate-dashboard-enter motion-safe:nth-2:[animation-delay:60ms] motion-safe:nth-3:[animation-delay:120ms] @max-[38rem]/dashboard:grid @max-[38rem]/dashboard:grid-cols-[minmax(0,1fr)_auto] @max-[38rem]/dashboard:items-center @max-[38rem]/dashboard:gap-x-4 @max-[38rem]/dashboard:gap-y-1 @max-[38rem]/dashboard:border-s-0 @max-[38rem]/dashboard:border-t @max-[38rem]/dashboard:px-5 @max-[38rem]/dashboard:py-3.5 @max-[38rem]/dashboard:first:border-t-0 @min-[60rem]/dashboard:px-6"
      aria-labelledby={id}
    >
      <div className="flex min-h-5 items-center justify-between gap-3 @max-[38rem]/dashboard:justify-start">
        <h2
          id={id}
          className="text-xs leading-5 font-medium text-muted-foreground"
        >
          {title}
        </h2>
        <span
          className="shrink-0 text-muted-foreground @max-[38rem]/dashboard:-order-1 [&>svg]:size-4 [&>svg]:stroke-[1.6]"
          aria-hidden="true"
        >
          {icon}
        </span>
      </div>
      <div className="mt-2 mb-2 flex min-h-12 items-center @max-[38rem]/dashboard:col-start-2 @max-[38rem]/dashboard:row-start-1 @max-[38rem]/dashboard:my-0 @max-[38rem]/dashboard:min-h-9">
        {children}
      </div>
      <div className="mt-auto flex min-h-8 items-end justify-between gap-3 @max-[38rem]/dashboard:col-span-2 @max-[38rem]/dashboard:min-h-6">
        <p className="text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
        {action}
      </div>
    </section>
  )
}

export function DashboardNumber({
  value,
  format,
}: {
  value: number
  format: (value: number) => string
}) {
  const formatted = format(value)
  return (
    // 数字位序不随页面 RTL 反转；辅助技术读取完整结果，不播报逐位动画。
    <output
      className="inline-flex font-heading text-[40px] leading-[1.15] font-medium tracking-tight tabular-nums [unicode-bidi:isolate] @max-[38rem]/dashboard:text-[32px]"
      aria-label={formatted}
      aria-live="off"
      dir="ltr"
      key={formatted}
    >
      {Array.from(formatted).map((glyph, index) => (
        <span
          className="inline-block overflow-hidden"
          aria-hidden="true"
          key={index}
        >
          <span
            className="inline-block motion-safe:animate-dashboard-digit"
            style={{ "--glyph-index": Math.min(index, 6) } as CSSProperties}
          >
            {glyph}
          </span>
        </span>
      ))}
    </output>
  )
}

export function DashboardPanel({
  title,
  meta,
  icon,
  action,
  children,
  className,
}: {
  title: string
  meta?: ReactNode
  icon?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  const id = useId()
  return (
    <section
      className={cn(
        "@container/panel flex min-w-0 flex-col gap-5 overflow-hidden rounded-2xl border bg-card p-5 shadow-xs transition-[border-color,box-shadow] duration-300 hover:border-primary/20 motion-safe:animate-dashboard-enter @min-[60rem]/dashboard:p-6",
        className
      )}
      aria-labelledby={id}
    >
      <header className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id={id}
            className="flex items-center gap-2 text-sm leading-6 font-semibold tracking-tight"
          >
            {icon && (
              <span
                className="shrink-0 text-muted-foreground [&>svg]:size-4 [&>svg]:stroke-[1.7]"
                aria-hidden="true"
              >
                {icon}
              </span>
            )}
            {title}
          </h2>
          {meta && (
            <div className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {meta}
            </div>
          )}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

export function DashboardState({
  pending,
  error,
  forbidden = false,
  onRetry,
  empty,
  children,
}: {
  pending: boolean
  error: Error | null
  forbidden?: boolean
  onRetry: () => void
  empty?: string
  children: ReactNode
}) {
  const { t } = useTranslation("common")
  if (error)
    return (
      <div className="flex min-h-20 flex-col items-start justify-center gap-3 text-xs leading-relaxed text-muted-foreground">
        <p role="alert" className="flex items-center gap-2 wrap-anywhere">
          {forbidden ? (
            <ShieldAlertIcon className="size-4 shrink-0" aria-hidden="true" />
          ) : (
            <TriangleAlertIcon className="size-4 shrink-0" aria-hidden="true" />
          )}
          {forbidden ? t("permissionDenied") : error.message}
        </p>
        {!forbidden && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            {t("retry")}
          </Button>
        )}
      </div>
    )
  if (pending)
    return (
      <div
        className="flex min-h-20 items-center gap-2 text-xs text-muted-foreground"
        role="status"
      >
        <LoaderCircleIcon
          className="size-4 shrink-0 motion-safe:animate-spin"
          aria-hidden="true"
        />
        {t("loading")}
      </div>
    )
  if (empty)
    return (
      <p className="grid min-h-40 flex-1 place-items-center p-5 text-center text-xs leading-relaxed text-muted-foreground">
        {empty}
      </p>
    )
  return children
}

export type DashboardDistributionItem = {
  id: string
  label: string
  value: number
  tone: "blue" | "teal" | "slate" | "amber"
}
const distributionTones = {
  blue: "[--segment-color:var(--primary)]",
  teal: "[--segment-color:var(--color-teal-600)] dark:[--segment-color:var(--color-teal-400)]",
  slate: "[--segment-color:var(--color-slate-400)]",
  amber:
    "[--segment-color:var(--color-amber-600)] dark:[--segment-color:var(--color-amber-400)]",
}
export function DashboardDistribution({
  items,
  totalLabel,
  format,
}: {
  items: DashboardDistributionItem[]
  totalLabel: string
  format: (value: number) => string
}) {
  // 分母使用同批状态计数，避免与独立总数查询的读取时点混用。
  const total = items.reduce((sum, item) => sum + item.value, 0)
  return (
    <div className="grid flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-5 @min-[60rem]/dashboard:grid-cols-1 @min-[60rem]/dashboard:justify-items-center @min-[60rem]/dashboard:gap-4">
      <div className="relative size-32 shrink-0 @min-[60rem]/dashboard:size-36">
        <svg
          viewBox="0 0 120 120"
          className="size-full -rotate-90 overflow-visible [&_circle]:fill-none [&_circle]:stroke-10"
          aria-hidden="true"
        >
          <circle className="stroke-muted" cx="60" cy="60" r="48" />
          {items.map((item, index) => {
            const length = total === 0 ? 0 : (item.value / total) * 100
            const start =
              total === 0
                ? 0
                : (items
                    .slice(0, index)
                    .reduce((sum, previous) => sum + previous.value, 0) /
                    total) *
                  100
            const arc = length + " " + (100 - length)
            return (
              <circle
                key={item.id}
                className={cn(
                  "stroke-(--segment-color) motion-safe:animate-dashboard-ring",
                  distributionTones[item.tone]
                )}
                cx="60"
                cy="60"
                r="48"
                pathLength="100"
                strokeDasharray={arc}
                strokeDashoffset={-start}
                style={
                  { "--arc": arc, "--segment-index": index } as CSSProperties
                }
              />
            )
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 [&_output]:text-[30px]">
          <DashboardNumber value={total} format={format} />
          <span className="text-xs text-muted-foreground">{totalLabel}</span>
        </div>
      </div>
      <ul className="w-full max-w-64 space-y-4">
        {items.map((item, index) => (
          <li key={item.id} className={distributionTones[item.tone]}>
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-xs leading-5 text-muted-foreground">
                <span className="size-1.5 shrink-0 rounded-full bg-(--segment-color)" />
                {item.label}
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums">
                {format(item.value)}
              </span>
            </div>
            <div
              className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted"
              aria-hidden="true"
            >
              <span
                className="block size-full origin-left [transform:scaleX(var(--ratio))] bg-(--segment-color) motion-safe:animate-dashboard-bar rtl:origin-right"
                style={
                  {
                    "--ratio": total === 0 ? 0 : item.value / total,
                    "--segment-index": index,
                  } as CSSProperties
                }
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function DashboardAvatar({ name }: { name: string }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
  return (
    <span
      className="grid size-9 shrink-0 place-items-center rounded-full border border-primary/15 bg-primary/5 font-heading text-xs font-medium text-primary transition-transform duration-300 ease-dashboard motion-safe:group-hover/record:scale-105"
      aria-hidden="true"
    >
      {initials}
    </span>
  )
}
export function DashboardBadge({
  children,
  tone = "neutral",
}: {
  children: ReactNode
  tone?: "neutral" | "positive" | "warning" | "danger"
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] leading-4 font-medium",
        {
          "bg-muted text-foreground/80": tone === "neutral",
          "bg-teal-500/8 text-teal-800 dark:text-teal-300": tone === "positive",
          "bg-amber-500/8 text-amber-800 dark:text-amber-300":
            tone === "warning",
          "bg-destructive/7 text-destructive": tone === "danger",
        }
      )}
    >
      <span
        className="size-1 shrink-0 rounded-full bg-current"
        aria-hidden="true"
      />
      {children}
    </span>
  )
}

const reducedMotionQuery = "(prefers-reduced-motion: reduce)"
function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(reducedMotionQuery)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}
function readReducedMotion() {
  return window.matchMedia(reducedMotionQuery).matches
}
export type DashboardTrendSeries = {
  id: string
  label: string
  data: DailyCountSeries
  tone: "blue" | "teal"
}
export function DashboardTrend({
  series,
  label,
  format,
  dateLabel,
}: {
  series: DashboardTrendSeries[]
  label: string
  format: (value: number) => string
  dateLabel: (date: string) => string
}) {
  const id = useId().replace(/:/g, "")
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    readReducedMotion
  )
  const rows = new Map<string, Record<string, string | number>>()
  for (const item of series)
    for (const point of item.data.points) {
      const row = rows.get(point.date) ?? { date: point.date }
      row[item.id] = point.count
      rows.set(point.date, row)
    }
  const points = [...rows.values()].sort((a, b) =>
    String(a.date).localeCompare(String(b.date))
  )
  const config = Object.fromEntries(
    series.map((item) => [
      item.id,
      {
        label: item.label,
        color:
          item.tone === "blue" ? "var(--primary)" : "var(--color-teal-600)",
      },
    ])
  )
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        {series.map((item) => (
          <div key={item.id}>
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  item.tone === "blue" ? "bg-primary" : "bg-teal-600"
                )}
              />
              {item.label}
            </p>
            <p className="mt-1 font-heading text-2xl leading-none font-medium tabular-nums">
              {format(
                item.data.points.reduce((sum, point) => sum + point.count, 0)
              )}
            </p>
          </div>
        ))}
      </div>
      <ChartContainer
        config={config}
        className="aspect-auto h-48 w-full shrink-0 @min-[60rem]/dashboard:h-52"
        role="group"
        aria-label={label}
        dir="ltr"
      >
        <AreaChart
          data={points}
          margin={{ top: 12, right: 10, bottom: 0, left: -18 }}
          accessibilityLayer
        >
          <defs>
            {series.map((item) => (
              <linearGradient
                key={item.id}
                id={id + item.id}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor={"var(--color-" + item.id + ")"}
                  stopOpacity={0.22}
                />
                <stop
                  offset="95%"
                  stopColor={"var(--color-" + item.id + ")"}
                  stopOpacity={0.01}
                />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 4" />
          <XAxis
            dataKey="date"
            tickFormatter={dateLabel}
            axisLine={false}
            tickLine={false}
            tickMargin={10}
            minTickGap={32}
            fontSize={11}
          />
          <YAxis
            allowDecimals={false}
            tickFormatter={format}
            axisLine={false}
            tickLine={false}
            tickMargin={8}
            width={44}
            domain={[0, "auto"]}
            fontSize={11}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(value) => dateLabel(String(value))}
                formatter={(value, name) => (
                  <div className="flex w-full items-center justify-between gap-6">
                    <span className="text-muted-foreground">
                      {String(name)}
                    </span>
                    <span className="font-medium tabular-nums">
                      {format(Number(value))}
                    </span>
                  </div>
                )}
              />
            }
          />
          {series.map((item) => (
            <Area
              key={item.id}
              dataKey={item.id}
              name={item.label}
              type="linear"
              stroke={"var(--color-" + item.id + ")"}
              strokeWidth={2}
              fill={"url(#" + id + item.id + ")"}
              isAnimationActive={!reducedMotion}
              animationDuration={900}
              animationEasing="ease-out"
            />
          ))}
        </AreaChart>
      </ChartContainer>
    </div>
  )
}
