"use client"

import { useMemo, useState, useTransition, type ReactNode } from "react"
import {
  AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid, PieChart, Pie, Cell,
} from "recharts"
import { format, parseISO, type Locale } from "date-fns"
import { useTranslations, useLocale } from "next-intl"
import { th, enUS } from "date-fns/locale"
import { useRouter, useSearchParams, usePathname } from "next/navigation"
import { Link } from "@/i18n/routing"
import BundleOrderDetails from "@/components/admin/BundleOrderDetails"
import type { BundleOrderDetailsData } from "@/lib/orderSales"

// Translation function returned by next-intl's useTranslations.
type TFunc = ReturnType<typeof useTranslations>

type TopProduct = {
  product_id: string
  name_th: string
  name_en: string
  total_revenue: number
  net_revenue: number
  order_count: number
  unique_customers: number
  avg_order: number
  is_consignment?: boolean
  commission_pct?: number | null
  last_sale?: string | Date | null
}

type VariantRow = {
  product_id: string
  product_name_th: string
  product_name_en: string
  variant_id: string | null
  label_th?: string | null
  label_en?: string | null
  order_count: number
  revenue: number
  duration_type?: string | null
  duration_days?: number | null
}

type TopVariant = {
  label_th?: string | null
  label_en?: string | null
  count: number
}

type OrderStatusRow = { status: string; count: number }
type PaymentRow = { payment_method: string; total?: number; count?: number }
type SourceRow = { source: string; total?: number; count?: number }
type RevenuePoint = { bucket: string; total: number; count: number }

type RecentOrder = {
  bundleDetails?: BundleOrderDetailsData | null
  id: string
  amount: number
  status: string
  payment_method?: string | null
  recorded_by_id?: string | null
  buyer_label?: string | null
  discount_amount?: number | null
  expected_amount?: number | null
  created_at?: string | Date | null
  paid_at?: string | Date | null
  users?: { avatar?: string | null; username?: string | null } | null
  products?: { name_th?: string | null; name_en?: string | null } | null
  product_variants?: { label_th?: string | null; label_en?: string | null } | null
  affiliate?: { code: string; name: string | null; via: string } | null
}

type AnalyticsData = {
  range?: {
    from?: string | null
    to?: string | null
    fromParam?: string | null
    toParam?: string | null
    granularity?: "hour" | "day" | "month"
  }
  revenueOverTime?: RevenuePoint[]
  ordersByStatus: OrderStatusRow[]
  ordersByPayment?: PaymentRow[]
  revenueBySource?: SourceRow[]
  totalStats?: {
    total_revenue: number
    total_orders: number
    unique_customers: number
    avg_order: number
  }
  netRevenue?: {
    total_gross: number
    total_net: number
    total_payout: number
    affiliate_committed: number
    affiliate_paid: number
    affiliate_total: number
    stripe_fee: number
    net_after_affiliate: number
  } | null
  stripeFees?: {
    gross: number
    fee: number
    net: number
    orders: number
    unknownCountry: number
    byMethod: { method: string; orders: number; gross: number; fee: number; net: number; unknownCountry: number }[]
  } | null
  topProducts: TopProduct[]
  topVariants: TopVariant[]
  productVariantBreakdown?: VariantRow[]
  recentOrders: RecentOrder[]
}

function fmt(n: number | null | undefined) {
  return `฿${Number(n ?? 0).toLocaleString()}`
}
function fmtShort(n: number) {
  if (n >= 1_000_000) return `฿${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000)     return `฿${(n / 1_000).toFixed(1)}k`
  return `฿${n}`
}

function ChartTooltip({ active, payload, label }: {
  active?: boolean
  payload?: Array<{ name: string; value: number; color?: string }>
  label?: string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-bg-card border border-accent/20 rounded-xl px-4 py-2.5 text-[13px] space-y-1">
      <p className="text-text-muted text-[11px]">{label}</p>
      {payload.map((p) => (
        <p key={p.name} style={{ color: p.color }} className="font-semibold">
          {["total", "revenue", "commission", "payout"].includes(p.name) ? fmt(p.value) : p.value}
        </p>
      ))}
    </div>
  )
}

function SourceCard({
  color, label, sub, revenue, count, percent, fmt, t,
}: {
  color: string; label: string; sub: string
  revenue: number; count: number; percent: number
  fmt: (n: number) => string; t: TFunc
}) {
  return (
    <div
      className="bg-bg-card border rounded-2xl p-5"
      style={{ borderColor: `${color}40` }}
    >
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <p className="text-[11px] tracking-widest text-text-muted uppercase mb-1">{label}</p>
          <p className="text-[11px] text-text-muted">{sub}</p>
        </div>
        <span
          className="text-[11px] font-bold px-2 py-0.5 rounded-md"
          style={{ background: `${color}20`, color }}
        >
          {percent.toFixed(1)}%
        </span>
      </div>
      <p className="text-[26px] font-bold" style={{ color }}>{fmt(revenue)}</p>
      <p className="text-[11px] text-text-muted mt-1">{t("orders_count", { count })}</p>
      <div className="h-1.5 bg-white/5 rounded-full overflow-hidden mt-3">
        <div className="h-full rounded-full transition-all"
          style={{ background: color, width: `${percent}%` }} />
      </div>
    </div>
  )
}

function StatCard({ label, value, sub, color = "text-text-base" }: {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  color?: string
}) {
  return (
    <div className="bg-bg-card border border-accent/10 rounded-2xl p-5">
      <p className="text-[11px] tracking-widest text-text-muted uppercase mb-2">{label}</p>
      <p className={`text-[24px] font-bold leading-none ${color}`}>{value}</p>
      {sub && <p className="text-[11px] text-text-muted mt-1.5">{sub}</p>}
    </div>
  )
}

function SectionTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="px-5 py-4 border-b border-white/5">
      <p className="text-[13px] font-semibold">{title}</p>
      {sub && <p className="text-[11px] text-text-muted mt-0.5">{sub}</p>}
    </div>
  )
}

const statusColors: Record<string, string> = {
  paid:      "#3ecf8e",
  pending:   "#f0c060",
  expired:   "#e0904a",
  cancelled: "#f87171",
}

const methodColors: Record<string, string> = {
  stripe:    "#6772e5",
  card:      "#6772e5",
  promptpay: "#1ba7e1",
  paypal:    "#009cde",
  discord:   "#5865f2",
  transfer:  "#f0c060",
  cash:      "#3ecf8e",
  other:     "#7a9bb8",
  manual:    "#f0c060",
}

// ── Top Products Table ──────────────────────────────────────────────────────
type SortKey = "total_revenue" | "net_revenue" | "order_count" | "unique_customers" | "avg_order"

function TopProductsTable({ products, locale, t }: { products: TopProduct[]; locale: string; t: TFunc }) {
  const [sort, setSort] = useState<SortKey>("total_revenue")
  const [dir,  setDir]  = useState<"desc" | "asc">("desc")

  const sorted = useMemo(() =>
    [...products].sort((a, b) => {
      const va = a[sort] ?? 0
      const vb = b[sort] ?? 0
      return dir === "desc" ? vb - va : va - vb
    }), [products, sort, dir])

  const maxRevenue = sorted[0]?.total_revenue ?? 1

  function toggleSort(key: SortKey) {
    if (sort === key) setDir(d => d === "desc" ? "asc" : "desc")
    else { setSort(key); setDir("desc") }
  }

  function SortTh({ label, k }: { label: string; k: SortKey }) {
    const active = sort === k
    return (
      <th
        onClick={() => toggleSort(k)}
        className={`px-4 py-3 font-medium text-right cursor-pointer select-none whitespace-nowrap transition ${
          active ? "text-accent-light" : "text-text-muted hover:text-text-base"
        }`}
      >
        {label} {active ? (dir === "desc" ? "↓" : "↑") : ""}
      </th>
    )
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px] min-w-[560px]">
        <thead>
          <tr className="text-left text-[11px] border-b border-white/5 bg-white/[0.02]">
            <th className="px-5 py-3 font-medium text-text-muted w-6">#</th>
            <th className="px-4 py-3 font-medium text-text-muted">{t("product")}</th>
            <SortTh label={t("revenue")}    k="total_revenue"    />
            <SortTh label={t("net_profit")} k="net_revenue"      />
            <SortTh label={t("orders")}     k="order_count"      />
            <SortTh label={t("customers")}  k="unique_customers" />
            <SortTh label={t("avg_order")}  k="avg_order"        />
            <th className="px-4 py-3 font-medium text-text-muted text-right">{t("last_sale")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {sorted.map((p, i) => {
            const name = locale === "th" ? p.name_th : p.name_en
            const revPct = (p.total_revenue / maxRevenue) * 100
            const profitPct = p.total_revenue > 0
              ? (p.net_revenue / p.total_revenue) * 100
              : 0

            return (
              <tr key={p.product_id} className="hover:bg-white/[0.02] transition group">
                {/* # */}
                <td className="px-5 py-3 text-text-muted text-[11px]">{i + 1}</td>

                {/* Product name + consignment badge + bar */}
                <td className="px-4 py-3 min-w-[180px]">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium truncate max-w-[160px]">{name}</span>
                    {p.is_consignment && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-orange-500/15 text-orange-400 flex-shrink-0">
                        Consign {p.commission_pct}%
                      </span>
                    )}
                  </div>
                  {/* Revenue bar */}
                  <div className="h-1 bg-white/5 rounded-full overflow-hidden w-full">
                    <div
                      className="h-full rounded-full bg-accent/60 transition-all"
                      style={{ width: `${revPct}%` }}
                    />
                  </div>
                </td>

                {/* Total Revenue */}
                <td className="px-4 py-3 text-right">
                  <p className="font-semibold text-accent-light">{fmtShort(p.total_revenue)}</p>
                </td>

                {/* Net Revenue + profit % */}
                <td className="px-4 py-3 text-right">
                  <p className="font-semibold text-green-400">{fmtShort(p.net_revenue)}</p>
                  <p className="text-[10px] text-text-muted">{profitPct.toFixed(0)}% {t("margin")}</p>
                </td>

                {/* Orders */}
                <td className="px-4 py-3 text-right font-medium">
                  {p.order_count.toLocaleString()}
                </td>

                {/* Unique Customers */}
                <td className="px-4 py-3 text-right text-text-muted">
                  {p.unique_customers.toLocaleString()}
                </td>

                {/* Avg Order */}
                <td className="px-4 py-3 text-right text-text-muted">
                  {fmtShort(p.avg_order)}
                </td>

                {/* Last Sale */}
                <td className="px-4 py-3 text-right text-text-muted whitespace-nowrap text-[12px]">
                  {p.last_sale
                    ? format(new Date(p.last_sale), "dd MMM yy")
                    : "—"}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ── Date Range Picker ──────────────────────────────────────────────────────
// Updates ?from=YYYY-MM-DD&to=YYYY-MM-DD on the URL. Server reads those and
// refetches all analytics queries.
function DateRangePicker({
  fromParam, toParam, pending, onApply, t, dateLocale,
}: {
  fromParam: string | null
  toParam: string | null
  pending: boolean
  onApply: (from: string | null, to: string | null) => void
  t: TFunc
  dateLocale: Locale
}) {
  const [customFrom, setCustomFrom] = useState(fromParam ?? "")
  const [customTo, setCustomTo] = useState(toParam ?? "")

  const ymd = (d: Date) => format(d, "yyyy-MM-dd")
  const today = new Date()
  const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1)
  const last7Start = new Date(today); last7Start.setDate(last7Start.getDate() - 6)
  const last30Start = new Date(today); last30Start.setDate(last30Start.getDate() - 29)

  const presets = [
    { key: "all",       label: t("range_all"),       from: null,                to: null },
    { key: "today",     label: t("range_today"),     from: ymd(today),          to: ymd(today) },
    { key: "yesterday", label: t("range_yesterday"), from: ymd(yesterday),      to: ymd(yesterday) },
    { key: "7d",        label: t("range_7d"),        from: ymd(last7Start),     to: ymd(today) },
    { key: "30d",       label: t("range_30d"),       from: ymd(last30Start),    to: ymd(today) },
  ]

  const activePreset = presets.find(p => p.from === fromParam && p.to === toParam)?.key ?? "custom"

  const summary = !fromParam && !toParam
    ? t("range_all")
    : fromParam && toParam && fromParam === toParam
      ? format(parseISO(fromParam), "d MMM yyyy", { locale: dateLocale })
      : fromParam && toParam
        ? `${format(parseISO(fromParam), "d MMM yyyy", { locale: dateLocale })} → ${format(parseISO(toParam), "d MMM yyyy", { locale: dateLocale })}`
        : fromParam
          ? `${t("range_from")} ${format(parseISO(fromParam), "d MMM yyyy", { locale: dateLocale })}`
          : `${t("range_until")} ${format(parseISO(toParam!), "d MMM yyyy", { locale: dateLocale })}`

  return (
    <div className="bg-bg-card border border-accent/10 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="text-[11px] uppercase tracking-widest text-text-muted">{t("range_label")}</p>
          <p className="text-[15px] font-semibold text-accent-light mt-0.5">{summary}</p>
        </div>
        {pending && (
          <div className="flex items-center gap-2 text-[12px] text-text-muted">
            <div className="w-3 h-3 border-2 border-accent border-t-transparent rounded-full animate-spin" />
            {t("range_loading")}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {presets.map(p => (
          <button
            key={p.key}
            disabled={pending}
            onClick={() => {
              setCustomFrom(p.from ?? "")
              setCustomTo(p.to ?? "")
              onApply(p.from, p.to)
            }}
            className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition disabled:opacity-50 ${
              activePreset === p.key
                ? "bg-accent/20 text-accent-light border border-accent/30"
                : "bg-white/[0.03] border border-white/5 text-text-muted hover:text-text-base hover:border-accent/20"
            }`}
          >
            {p.label}
          </button>
        ))}

        <div className="ml-auto flex items-center gap-2">
          <input
            type="date"
            value={customFrom}
            disabled={pending}
            max={customTo || undefined}
            onChange={(e) => setCustomFrom(e.target.value)}
            className="bg-white/[0.03] border border-accent/15 rounded-lg px-3 py-1.5 text-[12px] outline-none focus:border-accent/40 transition disabled:opacity-50"
          />
          <span className="text-text-muted text-[12px]">→</span>
          <input
            type="date"
            value={customTo}
            disabled={pending}
            min={customFrom || undefined}
            onChange={(e) => setCustomTo(e.target.value)}
            className="bg-white/[0.03] border border-accent/15 rounded-lg px-3 py-1.5 text-[12px] outline-none focus:border-accent/40 transition disabled:opacity-50"
          />
          <button
            disabled={pending || (customFrom === (fromParam ?? "") && customTo === (toParam ?? ""))}
            onClick={() => onApply(customFrom || null, customTo || null)}
            className="px-4 py-1.5 rounded-lg bg-accent hover:bg-accent-light text-white text-[12px] font-semibold transition disabled:opacity-30 disabled:cursor-not-allowed"
          >
            {t("range_apply")}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Product × Variant Breakdown ────────────────────────────────────────────
// Groups the flat per-variant rows by product. Each product card shows total
// order count + per-variant share with bar + %. Variants with 0 orders still
// appear so admins can see which variants aren't selling.
function ProductVariantBreakdown({
  rows, locale, t,
}: { rows: VariantRow[]; locale: string; t: TFunc }) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [hideEmpty, setHideEmpty] = useState(false)

  const grouped = useMemo(() => {
    const map = new Map<string, {
      product_id: string
      name: string
      total_orders: number
      total_revenue: number
      variants: VariantRow[]
    }>()
    for (const r of rows) {
      const name = locale === "th" ? r.product_name_th : r.product_name_en
      const existing = map.get(r.product_id) ?? {
        product_id: r.product_id,
        name,
        total_orders: 0,
        total_revenue: 0,
        variants: [] as VariantRow[],
      }
      existing.total_orders += r.order_count
      existing.total_revenue += r.revenue
      if (r.variant_id) existing.variants.push(r)
      map.set(r.product_id, existing)
    }
    return Array.from(map.values()).sort((a, b) => b.total_orders - a.total_orders)
  }, [rows, locale])

  const visible = hideEmpty ? grouped.filter(g => g.total_orders > 0) : grouped

  return (
    <div className="bg-bg-card border border-accent/10 rounded-2xl overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
        <div>
          <p className="text-[13px] font-semibold">{t("product_variant_breakdown")}</p>
          <p className="text-[11px] text-text-muted mt-0.5">{t("product_variant_breakdown_sub")}</p>
        </div>
        <label className="flex items-center gap-2 text-[11px] text-text-muted cursor-pointer select-none">
          <input
            type="checkbox"
            checked={hideEmpty}
            onChange={(e) => setHideEmpty(e.target.checked)}
            className="accent-accent w-3.5 h-3.5"
          />
          {t("hide_empty")}
        </label>
      </div>
      <div className="divide-y divide-white/5">
        {visible.length === 0 && (
          <p className="text-center text-text-muted italic py-10 text-[13px]">{t("no_data")}</p>
        )}
        {visible.map((g, gi) => {
          const isCollapsed = !!collapsed[g.product_id]
          const sortedVariants = [...g.variants].sort((a, b) => b.order_count - a.order_count)
          return (
            <div key={g.product_id ?? `product-${gi}`} className="px-5 py-4">
              <button
                type="button"
                onClick={() => setCollapsed(prev => ({ ...prev, [g.product_id]: !isCollapsed }))}
                className="w-full flex items-center justify-between gap-4 text-left group"
              >
                <div className="min-w-0">
                  <p className="font-semibold truncate">{g.name}</p>
                  <p className="text-[11px] text-text-muted mt-0.5">
                    {t("orders_count", { count: g.total_orders })} · {fmt(g.total_revenue)}
                  </p>
                </div>
                <svg
                  className={`text-text-muted transition-transform flex-shrink-0 ${isCollapsed ? "" : "rotate-180"}`}
                  width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              {!isCollapsed && (
                <div className="mt-3 space-y-1.5">
                  {sortedVariants.length === 0 && (
                    <p className="text-[11px] text-text-muted italic">{t("no_variants")}</p>
                  )}
                  {sortedVariants.map((v, vi) => {
                    const pct = g.total_orders > 0 ? (v.order_count / g.total_orders) * 100 : 0
                    const label = locale === "th" ? v.label_th : v.label_en
                    const durationBadge =
                      v.duration_type === "permanent"
                        ? t("permanent")
                        : v.duration_type === "days" && v.duration_days
                          ? `${v.duration_days}d`
                          : null
                    return (
                      <div key={v.variant_id ?? `variant-${g.product_id}-${vi}`} className="grid grid-cols-[1fr_auto] gap-3 items-center py-1.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-[12px] truncate">{label ?? "—"}</span>
                            {durationBadge && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-white/5 text-text-muted uppercase tracking-wider flex-shrink-0">
                                {durationBadge}
                              </span>
                            )}
                          </div>
                          <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full bg-accent/60 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                        <div className="text-right text-[12px] whitespace-nowrap min-w-[110px]">
                          <span className="font-semibold">{v.order_count}</span>
                          <span className="text-text-muted ml-2">{pct.toFixed(1)}%</span>
                          <p className="text-[10px] text-text-muted leading-tight">{fmt(v.revenue)}</p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ───────────────────────────────────────────────────────────────────────────
export default function AnalyticsClient({ data }: { data: AnalyticsData }) {
  const t = useTranslations("Analytics")
  // Channel labels live in the Admin namespace (shared with /admin/orders).
  const tAdmin = useTranslations("Admin")
  const locale = useLocale()
  const dateLocale = locale === "th" ? th : enUS

  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [pending, startTransition] = useTransition()

  const fromParam = data.range?.fromParam ?? null
  const toParam = data.range?.toParam ?? null
  const granularity: "hour" | "day" | "month" = data.range?.granularity ?? "month"

  function applyRange(from: string | null, to: string | null) {
    const params = new URLSearchParams(searchParams?.toString() ?? "")
    if (from) params.set("from", from); else params.delete("from")
    if (to) params.set("to", to); else params.delete("to")
    const qs = params.toString()
    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    })
  }

  // Format bucket label based on granularity. Buckets are Bangkok-local
  // periods (their instant = Bangkok midnight / hour start), so labels MUST be
  // rendered in Asia/Bangkok explicitly — date-fns `format` uses the browser's
  // timezone, which would shift every label a day back for viewers west of
  // UTC+7 (e.g. a sale on 11 Jul would label as 10 Jul).
  const chartData = useMemo(() => {
    const intlLocale = locale === "th" ? "th-TH" : "en-GB"
    const fmtHour = new Intl.DateTimeFormat(intlLocale, {
      timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hour12: false,
    })
    const fmtDay = new Intl.DateTimeFormat(intlLocale, {
      timeZone: "Asia/Bangkok", day: "2-digit", month: "short",
    })
    const fmtMonth = new Intl.DateTimeFormat(intlLocale, {
      timeZone: "Asia/Bangkok", month: "short", year: "numeric",
    })
    const fmtBucket = (iso: string) => {
      const d = parseISO(iso)
      if (granularity === "hour") return fmtHour.format(d)
      if (granularity === "day") return fmtDay.format(d)
      return fmtMonth.format(d)
    }
    return (data.revenueOverTime ?? []).map((r) => ({
      bucket: fmtBucket(r.bucket),
      total: r.total,
      count: r.count,
    }))
  }, [data.revenueOverTime, granularity, locale])

  const granularityLabel =
    granularity === "hour"  ? t("granularity_hourly")
    : granularity === "day" ? t("granularity_daily")
    : t("granularity_monthly")

  const totalPaid    = data.ordersByStatus?.find((s) => s.status === "paid")?.count    ?? 0
  const totalPending = data.ordersByStatus?.find((s) => s.status === "pending")?.count ?? 0
  const totalExpired = data.ordersByStatus?.find((s) => s.status === "expired")?.count ?? 0
  const conversionRate = data.totalStats?.total_orders
    ? ((totalPaid / data.totalStats.total_orders) * 100).toFixed(1)
    : "0"

  // Per-channel rows from server: stripe+card already collapsed to 'stripe'.
  // Order by revenue desc so the biggest channel shows first.
  const channelLabel = (m: string): string => {
    if (m === "stripe" || m === "card") return t("card_stripe")
    if (m === "promptpay") return tAdmin("channel_promptpay")
    if (m === "paypal")    return tAdmin("channel_paypal")
    if (m === "discord")   return tAdmin("channel_discord")
    if (m === "transfer")  return tAdmin("channel_transfer")
    if (m === "cash")      return tAdmin("channel_cash")
    if (m === "other")     return tAdmin("channel_other")
    return m
  }
  const paymentChannels = (data.ordersByPayment ?? [])
    .map((p) => ({
      method:  p.payment_method,
      revenue: p.total ?? 0,
      count:   p.count ?? 0,
      label:   channelLabel(p.payment_method),
      color:   methodColors[p.payment_method] ?? "#7a9bb8",
    }))
    .sort((a, b) => b.revenue - a.revenue)

  const totalChannelRevenue = paymentChannels.reduce((sum, p) => sum + p.revenue, 0)

  // Source split: stripe (recorded_by_id IS NULL) vs manual admin entry.
  const sourceRows = (data.revenueBySource ?? [])
  const stripeSource = sourceRows.find((r) => r.source === "stripe")
  const manualSource = sourceRows.find((r) => r.source === "manual")
  const stripeSourceRevenue = stripeSource?.total ?? 0
  const manualSourceRevenue = manualSource?.total ?? 0
  const stripeSourceCount   = stripeSource?.count ?? 0
  const manualSourceCount   = manualSource?.count ?? 0
  const totalSourceRevenue  = stripeSourceRevenue + manualSourceRevenue
  return (
    <div className={`space-y-6 transition-opacity ${pending ? "opacity-60" : ""}`}>
      {/* Header */}
      <div>
        <h1 className="text-[24px] font-bold">{t("title")}</h1>
        <p className="text-text-muted text-[13px] mt-0.5">
          {format(new Date(), "EEEE, d MMMM yyyy", { locale: dateLocale })}
        </p>
      </div>

      {/* ── Date Range Picker (global filter) ── */}
      <DateRangePicker
        fromParam={fromParam}
        toParam={toParam}
        pending={pending}
        onApply={applyRange}
        t={t}
        dateLocale={dateLocale}
      />

      {/* ── Row 1: Core Stats ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label={t("total_revenue")}    value={fmt(data.totalStats?.total_revenue)}  sub={t("orders_count", { count: data.totalStats?.total_orders ?? 0 })} color="text-accent-light" />
        <StatCard label={t("avg_order_value")}  value={fmt(data.totalStats?.avg_order)}      color="text-purple-400" />
        <StatCard label={t("unique_customers")} value={Number(data.totalStats?.unique_customers ?? 0).toLocaleString()} color="text-green-400" />
        <StatCard label={t("conversion_rate")}  value={`${conversionRate}%`} sub={`${totalPaid} / ${data.totalStats?.total_orders ?? 0}`} color="text-yellow-400" />
      </div>

      {/* ── Row 2: Net Revenue (gross → −consignment → −affiliate = net) ── */}
      {data.netRevenue && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <StatCard label={t("gross_revenue")}    value={fmt(data.netRevenue.total_gross)}  sub={t("before_commission")} color="text-text-base" />
            <StatCard label={t("store_net_consignment")} value={fmt(data.netRevenue.total_net)} sub={t("after_commission")}  color="text-text-base" />
            <StatCard label={t("owner_payout_due")} value={fmt(data.netRevenue.total_payout)} sub={t("consignment_owners")} color="text-orange-400" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <StatCard label={t("stripe_fee")} value={`−${fmt(data.netRevenue.stripe_fee)}`}
              sub={data.stripeFees ? t("orders_n", { n: data.stripeFees.orders }) : undefined}
              color="text-orange-400" />
            <StatCard label={t("affiliate_commission")} value={`−${fmt(data.netRevenue.affiliate_total)}`}
              sub={`${t("committed")} ${fmt(data.netRevenue.affiliate_committed)} · ${t("paid_out")} ${fmt(data.netRevenue.affiliate_paid)}`}
              color="text-red-400" />
            <StatCard label={t("net_after_affiliate")} value={fmt(data.netRevenue.net_after_affiliate)}
              sub={t("net_revenue")} color="text-green-400" />
          </div>

          {/* Stripe fee breakdown per payment method — makes the deduction auditable */}
          {data.stripeFees && data.stripeFees.byMethod.length > 0 && (
            <div className="bg-bg-card border border-accent/10 rounded-2xl overflow-hidden">
              <SectionTitle title={t("stripe_fee_breakdown")} sub={t("stripe_fee_rates")} />
              <div className="overflow-x-auto">
                <table className="w-full text-[12.5px] min-w-[520px]">
                  <thead>
                    <tr className="text-left text-[11px] text-text-muted border-b border-white/5 bg-white/[0.015]">
                      <th className="px-5 py-2.5 font-medium">{t("method")}</th>
                      <th className="px-4 py-2.5 font-medium text-right">{t("orders")}</th>
                      <th className="px-4 py-2.5 font-medium text-right">{t("gross_revenue")}</th>
                      <th className="px-4 py-2.5 font-medium text-right">{t("stripe_fee")}</th>
                      <th className="px-4 py-2.5 font-medium text-right">{t("net_revenue")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {data.stripeFees.byMethod.map((m) => (
                      <tr key={m.method} className="hover:bg-accent/[0.04] transition-colors">
                        <td className="px-5 py-2.5">
                          <span className="capitalize">{m.method}</span>
                          {m.unknownCountry > 0 && (
                            <span className="text-[10px] text-amber-500/80 ml-2">
                              {t("unknown_country_note", { n: m.unknownCountry })}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-text-muted">{m.orders.toLocaleString()}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-text-muted">{fmt(m.gross)}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-orange-400">−{fmt(m.fee)}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold">{fmt(m.net)}</td>
                      </tr>
                    ))}
                    <tr className="bg-white/[0.02] font-semibold">
                      <td className="px-5 py-2.5">{t("total")}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{data.stripeFees.orders.toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{fmt(data.stripeFees.gross)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-orange-400">−{fmt(data.stripeFees.fee)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-green-400">{fmt(data.stripeFees.net)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Row 3: Order Status ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-bg-card border border-green-500/20  rounded-2xl p-4 text-center">
          <p className="text-[11px] text-text-muted uppercase tracking-widest mb-1">Paid</p>
          <p className="text-[28px] font-bold text-green-400">{totalPaid}</p>
        </div>
        <div className="bg-bg-card border border-orange-500/20 rounded-2xl p-4 text-center">
          <p className="text-[11px] text-text-muted uppercase tracking-widest mb-1">Pending</p>
          <p className="text-[28px] font-bold text-orange-400">{totalPending}</p>
        </div>
        <div className="bg-bg-card border border-red-500/20    rounded-2xl p-4 text-center">
          <p className="text-[11px] text-text-muted uppercase tracking-widest mb-1">Expired</p>
          <p className="text-[28px] font-bold text-red-400">{totalExpired}</p>
        </div>
      </div>

      {/* ── Row 4: Revenue Chart ── */}
      <div className="bg-bg-card border border-accent/10 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
          <div>
            <p className="text-[13px] font-semibold">{t("revenue_over_time")}</p>
            <p className="text-[11px] text-text-muted mt-0.5">
              {t("paid_orders_only")} · {granularityLabel}
            </p>
          </div>
          <span className="text-[10px] px-2.5 py-1 rounded-full bg-accent/10 border border-accent/20 text-accent-light uppercase tracking-wider font-bold">
            {granularity}
          </span>
        </div>
        <div className="p-5">
          {chartData.length === 0 ? (
            <p className="text-center text-text-muted italic py-14 text-[13px]">{t("no_data_range")}</p>
          ) : (
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#427ab5" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#427ab5" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,.05)" />
              <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: "#7a9bb8" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#7a9bb8" }} axisLine={false} tickLine={false}
                tickFormatter={(v) => `฿${(v / 1000).toFixed(0)}k`} />
              <Tooltip content={<ChartTooltip />} />
              <Area type="monotone" dataKey="total" name="total" stroke="#427ab5" strokeWidth={2} fill="url(#grad)" />
            </AreaChart>
          </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* ── Row 5a: Sales Source (Stripe vs Manual admin entry) ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <SourceCard
          color="#6772e5"
          label={t("source_stripe_label")}
          sub={t("source_stripe_sub")}
          revenue={stripeSourceRevenue}
          count={stripeSourceCount}
          percent={totalSourceRevenue ? (stripeSourceRevenue / totalSourceRevenue) * 100 : 0}
          fmt={fmt}
          t={t}
        />
        <SourceCard
          color="#f0c060"
          label={t("source_manual_label")}
          sub={t("source_manual_sub")}
          revenue={manualSourceRevenue}
          count={manualSourceCount}
          percent={totalSourceRevenue ? (manualSourceRevenue / totalSourceRevenue) * 100 : 0}
          fmt={fmt}
          t={t}
        />
      </div>

      {/* ── Row 5b: Payment Methods (per-channel, dynamic) + Top Products ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-bg-card border border-accent/10 rounded-2xl overflow-hidden">
          <SectionTitle title={t("payment_methods")} sub={t("revenue_by_channel")} />
          <div className="p-5 space-y-4">
            {paymentChannels.length === 0 ? (
              <p className="text-center text-text-muted italic py-6 text-[13px]">{t("no_data_range")}</p>
            ) : (
              <>
                {paymentChannels.map((c) => (
                  <div key={c.method} className="space-y-1.5">
                    <div className="flex items-center justify-between text-[13px]">
                      <div className="flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full" style={{ background: c.color }} />
                        <span className="font-medium">{c.label}</span>
                      </div>
                      <span className="font-semibold text-accent-light">{fmt(c.revenue)}</span>
                    </div>
                    <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                      <div className="h-full rounded-full transition-all"
                        style={{
                          background: c.color,
                          width: `${totalChannelRevenue ? (c.revenue / totalChannelRevenue) * 100 : 0}%`,
                        }} />
                    </div>
                    <p className="text-[11px] text-text-muted">
                      {t("orders_count", { count: c.count })}
                    </p>
                  </div>
                ))}

                <div className="h-px bg-white/5" />

                <ResponsiveContainer width="100%" height={160}>
                  <PieChart>
                    <Pie
                      data={paymentChannels.map((c) => ({ name: c.label, value: c.revenue, color: c.color }))}
                      dataKey="value" nameKey="name"
                      cx="50%" cy="50%"
                      innerRadius={38} outerRadius={60}
                      paddingAngle={3}
                    >
                      {paymentChannels.map((c) => (
                        <Cell key={c.method} fill={c.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => fmt(v as number)} />
                  </PieChart>
                </ResponsiveContainer>
              </>
            )}
          </div>
        </div>

        {/* ── Top Products (full table) ── */}
        <div className="lg:col-span-2 bg-bg-card border border-accent/10 rounded-2xl overflow-hidden">
          <SectionTitle title={t("top_products")} sub={t("top_products_sub")} />
          <TopProductsTable products={data.topProducts} locale={locale} t={t} />
        </div>
      </div>

      {/* ── Row 6: Variants + Order Status ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-bg-card border border-accent/10 rounded-2xl overflow-hidden">
          <SectionTitle title={t("top_variants")} sub={t("by_orders")} />
          <div className="p-5">
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={data.topVariants} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,.05)" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#7a9bb8" }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey={locale === "th" ? "label_th" : "label_en"}
                  tick={{ fontSize: 11, fill: "#7a9bb8" }} axisLine={false} tickLine={false} width={70} />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="count" fill="#427ab5" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-bg-card border border-accent/10 rounded-2xl overflow-hidden">
          <SectionTitle title={t("order_status_distribution")} sub={t("all_time")} />
          <div className="p-5 flex gap-6 items-center">
            <ResponsiveContainer width={160} height={160}>
              <PieChart>
                <Pie data={data.ordersByStatus} dataKey="count" nameKey="status"
                  cx="50%" cy="50%" innerRadius={45} outerRadius={70} paddingAngle={3}>
                  {data.ordersByStatus.map((entry) => (
                    <Cell key={entry.status} fill={statusColors[entry.status] ?? "#7a9bb8"} />
                  ))}
                </Pie>
                <Tooltip formatter={(v, name) => [v, name]} />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex-1 space-y-2">
              {data.ordersByStatus.map((s) => (
                <div key={s.status} className="flex items-center justify-between text-[13px]">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full flex-shrink-0"
                      style={{ background: statusColors[s.status] ?? "#7a9bb8" }} />
                    <span className="text-text-muted capitalize">{s.status}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{s.count}</span>
                    <span className="text-[11px] text-text-muted">
                      ({data.totalStats?.total_orders
                        ? ((s.count / data.totalStats.total_orders) * 100).toFixed(0)
                        : 0}%)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Row 6.5: Product × Variant Breakdown ── */}
      {data.productVariantBreakdown && (
        <ProductVariantBreakdown
          rows={data.productVariantBreakdown}
          locale={locale}
          t={t}
        />
      )}

      {/* ── Row 7: Recent Orders ── */}
      <div className="bg-bg-card border border-accent/10 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
          <div>
            <p className="text-[13px] font-semibold">{t("recent_orders")}</p>
            <p className="text-[11px] text-text-muted">{t("orders_count", { count: data.recentOrders.length })}</p>
          </div>
          <Link href="/admin/orders" className="text-[12px] text-accent-light hover:underline">
            {t("view_all")} →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] min-w-[820px]">
            <thead>
              <tr className="text-left text-[11px] text-text-muted border-b border-white/5 bg-white/[0.02]">
                <th className="px-5 py-3 font-medium">{t("user")}</th>
                <th className="px-4 py-3 font-medium">{t("product")}</th>
                <th className="px-4 py-3 font-medium">{t("variant")}</th>
                <th className="px-4 py-3 font-medium">{t("affiliate")}</th>
                <th className="px-4 py-3 font-medium">{t("amount")}</th>
                <th className="px-4 py-3 font-medium">{t("method")}</th>
                <th className="px-4 py-3 font-medium">{t("status")}</th>
                <th className="px-4 py-3 font-medium">{t("date")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data.recentOrders.map((o) => {
                const pm = o.payment_method || "stripe"
                const pmColor = methodColors[pm] ?? "#6772e5"
                return (
                <tr key={o.id} className="hover:bg-white/[0.02] transition">
                  <td className="px-5 py-3">
                    {o.recorded_by_id ? (
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-yellow-500/15 border border-yellow-500/30 flex items-center justify-center text-[10px] font-bold text-yellow-500">
                          M
                        </div>
                        <span>{o.buyer_label ?? o.users?.username ?? "—"}</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        {o.users?.avatar ? (
                          <img src={o.users.avatar} className="w-6 h-6 rounded-full object-cover" />
                        ) : (
                          <div className="w-6 h-6 rounded-full bg-accent/20 flex items-center justify-center text-[10px]">
                            {o.users?.username?.[0]?.toUpperCase()}
                          </div>
                        )}
                        <span>{o.users?.username ?? "—"}</span>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-text-muted max-w-[220px]">
                    <p>{locale === "th" ? o.products?.name_th : o.products?.name_en ?? "—"}</p>
                    {o.bundleDetails && <BundleOrderDetails details={o.bundleDetails} name={(locale === 'th' ? o.products?.name_th : o.products?.name_en) || 'Membership'} amount={o.amount} locale={locale} />}
                  </td>
                  <td className="px-4 py-3 text-text-muted">
                    {locale === "th" ? o.product_variants?.label_th : o.product_variants?.label_en ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    {o.affiliate ? (
                      <span className="text-[11px] font-mono text-accent-light bg-accent/10 px-2 py-0.5 rounded whitespace-nowrap">{o.affiliate.code}</span>
                    ) : <span className="text-text-muted">—</span>}
                  </td>
                  <td className="px-4 py-3 font-semibold text-accent-light">{fmt(o.amount)}</td>
                  <td className="px-4 py-3">
                    <span className="text-[11px] px-2 py-0.5 rounded-full font-medium capitalize"
                      style={{ background: `${pmColor}20`, color: pmColor }}>
                      {channelLabel(pm)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                      o.status === "paid"    ? "bg-green-500/15 text-green-400"   :
                      o.status === "pending" ? "bg-orange-500/15 text-orange-400" :
                      o.status === "expired" ? "bg-red-500/15 text-red-400"       :
                      "bg-white/5 text-text-muted"
                    }`}>
                      {tAdmin(o.status)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-text-muted whitespace-nowrap text-[12px]">
                    {o.created_at ? format(new Date(o.created_at), "dd MMM HH:mm", { locale: dateLocale }) : "—"}
                  </td>
                </tr>
              )})}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

// "use client"

// import { useMemo, useState } from "react"
// import {
//   AreaChart, Area, BarChart, Bar,
//   XAxis, YAxis, Tooltip, ResponsiveContainer,
//   CartesianGrid, PieChart, Pie, Cell,
// } from "recharts"
// import { format, parseISO, eachDayOfInterval, subDays } from "date-fns"
// import { useTranslations, useLocale } from "next-intl"
// import { th, enUS } from "date-fns/locale"
// import { 
//   TrendingUp, Users, ShoppingCart, DollarSign, 
//   ArrowUpRight, CreditCard, Wallet, Package 
// } from "lucide-react"

// // --- Interfaces สำหรับกำหนด Type ---
// interface ChartDataPoint {
//   label: string;
//   total: number;
//   count: number;
// }

// interface AnalyticsData {
//   monthlyRevenue: any[];
//   topProducts: any[];
//   recentOrders: any[];
//   ordersByStatus: { status: string; count: number }[];
//   ordersByPayment: { payment_method: string; total: number; count?: number }[];
//   dailyRevenue30: any[];
//   totalStats: {
//     total_revenue: number;
//     total_orders: number;
//     unique_customers: number;
//     avg_order: number;
//   };
//   netRevenue: {
//     total_gross: number;
//     total_net: number;
//     total_payout: number;
//   };
// }

// // Formatting Utilities
// const fmt = (n: number) => `฿${Number(n ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`
// const fmtShort = (n: number) => {
//   if (n >= 1_000_000) return `฿${(n / 1_000_000).toFixed(1)}M`
//   if (n >= 1_000) return `฿${(n / 1_000).toFixed(1)}k`
//   return `฿${Math.floor(n)}`
// }

// function ChartTooltip({ active, payload, label }: any) {
//   if (!active || !payload?.length) return null
//   return (
//     <div className="bg-[#1a1f2e] border border-white/10 rounded-lg p-3 shadow-xl backdrop-blur-md">
//       <p className="text-gray-400 text-[11px] mb-2 font-medium uppercase">{label}</p>
//       {payload.map((p: any) => (
//         <div key={p.name} className="flex items-center gap-3 justify-between">
//           <div className="flex items-center gap-1.5">
//             <div className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
//             <span className="text-white/70 text-[13px]">{p.name === 'total' ? 'Revenue' : p.name}</span>
//           </div>
//           <span className="text-white font-bold text-[13px]">
//             {typeof p.value === 'number' && p.value > 100 ? fmt(p.value) : p.value}
//           </span>
//         </div>
//       ))}
//     </div>
//   )
// }

// function StatCard({ label, value, sub, icon: Icon, colorClass, trend }: any) {
//   return (
//     <div className="bg-bg-card border border-white/5 rounded-2xl p-5 hover:border-accent/20 transition-all group">
//       <div className="flex justify-between items-start mb-4">
//         <div className={`p-2.5 rounded-xl bg-white/5 group-hover:scale-110 transition-transform ${colorClass}`}>
//           <Icon size={20} />
//         </div>
//         {trend && (
//           <span className="text-[11px] font-medium text-green-400 bg-green-400/10 px-2 py-0.5 rounded-full flex items-center gap-1">
//             <ArrowUpRight size={12} /> {trend}
//           </span>
//         )}
//       </div>
//       <p className="text-[12px] font-medium text-text-muted uppercase tracking-wider">{label}</p>
//       <div className="flex items-baseline gap-2 mt-1">
//         <h3 className="text-2xl font-bold text-text-base tracking-tight">{value}</h3>
//       </div>
//       {sub && <p className="text-[12px] text-text-muted mt-2 flex items-center gap-1.5">{sub}</p>}
//     </div>
//   )
// }

// const STATUS_COLORS: Record<string, string> = {
//   paid: "#10b981", 
//   pending: "#f59e0b", 
//   expired: "#ef4444", 
//   cancelled: "#6b7280", 
// }

// export default function AnalyticsClient({ data }: { data: AnalyticsData }) {
//   const t = useTranslations("Analytics")
//   const locale = useLocale()
//   const dateLocale = locale === "th" ? th : enUS
//   const [revenueView, setRevenueView] = useState<"30d" | "6m">("30d")

//   // ระบุ Type ให้กับ d ใน map เพื่อแก้ Error
//   const chartData = useMemo<ChartDataPoint[]>(() => {
//     if (revenueView === "30d") {
//       const days = eachDayOfInterval({ start: subDays(new Date(), 29), end: new Date() })
//       return days.map((d: Date) => {
//         const key = format(d, "yyyy-MM-dd")
//         const found = data.dailyRevenue30.find((r: any) => format(parseISO(r.day), "yyyy-MM-dd") === key)
//         return { 
//           label: format(d, "dd MMM", { locale: dateLocale }), 
//           total: found?.total ?? 0, 
//           count: found?.count ?? 0 
//         }
//       })
//     }
//     return data.monthlyRevenue.map((m: any) => ({
//       label: format(parseISO(m.month), "MMM yyyy", { locale: dateLocale }),
//       total: m.total,
//       count: m.count,
//     }))
//   }, [revenueView, data, dateLocale])

//   const totalPaid = data.ordersByStatus?.find((s: any) => s.status === "paid")?.count ?? 0
//   const convRate = data.totalStats?.total_orders ? ((totalPaid / data.totalStats.total_orders) * 100).toFixed(1) : "0"

//   // แก้จุดที่ Error โดยระบุ Type ให้ d: ChartDataPoint
//   const maxVal = useMemo(() => {
//     if (chartData.length === 0) return 0;
//     return Math.max(...chartData.map((d: ChartDataPoint) => d.total));
//   }, [chartData]);

//   return (
//     <div className="max-w-[1600px] mx-auto space-y-8 p-2">
//       {/* Header */}
//       <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
//         <div>
//           <h1 className="text-[26px] font-bold">{t("title")}</h1>
          
//           <p className="text-text-muted flex items-center gap-2 mt-1">
//             <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
//             {format(new Date(), "EEEE, d MMMM yyyy", { locale: dateLocale })}
//           </p>
//         </div>
//         <div className="flex p-1 bg-white/5 rounded-xl border border-white/10">
//           {(["30d", "6m"] as const).map((v) => (
//             <button key={v} onClick={() => setRevenueView(v)}
//               className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
//                 revenueView === v ? "bg-accent text-white shadow-lg" : "text-text-muted hover:text-white"
//               }`}>
//               {t(`view_${v}`)}
//             </button>
//           ))}
//         </div>
//       </div>

//       {/* Stats Grid */}
//       <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
//         <StatCard 
//           label={t("total_revenue")} 
//           value={fmt(data.totalStats?.total_revenue)} 
//           sub={`${data.totalStats?.total_orders} Orders total`}
//           icon={DollarSign}
//           colorClass="text-blue-400"
//         />
//         <StatCard 
//           label={t("net_profit")} 
//           value={fmt(data.netRevenue?.total_net)} 
//           sub={`Margin: ${((data.netRevenue?.total_net / data.netRevenue?.total_gross) * 100 || 0).toFixed(1)}%`}
//           icon={TrendingUp}
//           colorClass="text-emerald-400"
//         />
//         <StatCard 
//           label={t("unique_customers")} 
//           value={Number(data.totalStats?.unique_customers).toLocaleString()} 
//           sub="Loyal users base"
//           icon={Users}
//           colorClass="text-purple-400"
//         />
//         <StatCard 
//           label={t("conversion_rate")} 
//           value={`${convRate}%`} 
//           sub={`${totalPaid} Successful payments`}
//           icon={ShoppingCart}
//           colorClass="text-amber-400"
//         />
//       </div>

//       <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
//         {/* Main Revenue Chart */}
//         <div className="lg:col-span-2 bg-bg-card border border-white/5 rounded-2xl overflow-hidden shadow-sm">
//           <div className="px-6 py-5 border-b border-white/5 flex justify-between items-center">
//             <div>
//               <h3 className="text-sm font-bold text-white uppercase tracking-wider">{t("revenue_over_time")}</h3>
//               <p className="text-[11px] text-text-muted">Net sales performance monitoring</p>
//             </div>
//             <div className="text-right">
//               <p className="text-xs text-text-muted italic">Peak: {fmtShort(maxVal)}</p>
//             </div>
//           </div>
//           <div className="p-6">
//             <ResponsiveContainer width="100%" height={300}>
//               <AreaChart data={chartData}>
//                 <defs>
//                   <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
//                     <stop offset="5%" stopColor="#427ab5" stopOpacity={0.3}/>
//                     <stop offset="95%" stopColor="#427ab5" stopOpacity={0}/>
//                   </linearGradient>
//                 </defs>
//                 <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" vertical={false} />
//                 <XAxis dataKey="label" tick={{fontSize: 10, fill: '#64748b'}} axisLine={false} tickLine={false} minTickGap={20} />
//                 <YAxis tick={{fontSize: 10, fill: '#64748b'}} axisLine={false} tickLine={false} tickFormatter={fmtShort} />
//                 <Tooltip content={<ChartTooltip />} cursor={{stroke: '#427ab5', strokeWidth: 1}} />
//                 <Area type="monotone" dataKey="total" name="total" stroke="#427ab5" strokeWidth={3} fillOpacity={1} fill="url(#colorRev)" animationDuration={1500} />
//               </AreaChart>
//             </ResponsiveContainer>
//           </div>
//         </div>

//         {/* Payment & Payouts */}
//         <div className="bg-bg-card border border-white/5 rounded-2xl p-6 space-y-6">
//           <div>
//             <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4">{t("payment_methods")}</h3>
//             <div className="space-y-4">
//               {data.ordersByPayment.map((p: any) => {
//                 const method = p.payment_method?.toLowerCase() || 'stripe'
//                 const color = method === 'promptpay' ? '#1ba7e1' : '#6772e5'
//                 const percentage = (p.total / (data.totalStats.total_revenue || 1) * 100).toFixed(1)
//                 return (
//                   <div key={method} className="space-y-2">
//                     <div className="flex justify-between text-xs">
//                       <span className="text-text-muted flex items-center gap-2">
//                         <CreditCard size={14} className={method === 'promptpay' ? 'text-sky-400' : 'text-indigo-400'} />
//                         {method.toUpperCase()}
//                       </span>
//                       <span className="font-bold text-white">{percentage}%</span>
//                     </div>
//                     <div className="h-2 bg-white/5 rounded-full overflow-hidden">
//                       <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${percentage}%`, backgroundColor: color }} />
//                     </div>
//                   </div>
//                 )
//               })}
//             </div>
//           </div>

//           <div className="pt-6 border-t border-white/5">
//             <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4">Payout Analysis</h3>
//             <div className="bg-white/5 rounded-xl p-4 space-y-3">
//               <div className="flex justify-between items-center">
//                 <span className="text-xs text-text-muted">Total Payout Due</span>
//                 <span className="text-sm font-bold text-orange-400">{fmt(data.netRevenue?.total_payout)}</span>
//               </div>
//               <div className="flex justify-between items-center">
//                 <span className="text-xs text-text-muted">Consignment Fee</span>
//                 <span className="text-sm font-bold text-emerald-400">{fmt(data.netRevenue?.total_gross - data.netRevenue?.total_net - data.netRevenue?.total_payout)}</span>
//               </div>
//             </div>
//           </div>
//         </div>
//       </div>

//       {/* Top Products Table */}
//       <div className="bg-bg-card border border-white/5 rounded-2xl overflow-hidden shadow-sm">
//         <div className="px-6 py-5 border-b border-white/5 flex justify-between items-center">
//           <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
//             <Package size={18} className="text-accent" /> {t("top_products")}
//           </h3>
//           <span className="text-xs text-text-muted">Sorted by Gross Revenue</span>
//         </div>
//         <div className="overflow-x-auto">
//           <table className="w-full text-left">
//             <thead>
//               <tr className="bg-white/[0.01]">
//                 <th className="px-6 py-4 text-[11px] font-bold text-text-muted uppercase tracking-widest">{t("product")}</th>
//                 <th className="px-6 py-4 text-[11px] font-bold text-text-muted uppercase tracking-widest text-center">{t("orders")}</th>
//                 <th className="px-6 py-4 text-[11px] font-bold text-text-muted uppercase tracking-widest text-right">{t("revenue")}</th>
//                 <th className="px-6 py-4 text-[11px] font-bold text-text-muted uppercase tracking-widest text-right">{t("net_profit")}</th>
//                 <th className="px-6 py-4 text-[11px] font-bold text-text-muted uppercase tracking-widest text-right">Avg. Ticket</th>
//               </tr>
//             </thead>
//             <tbody className="divide-y divide-white/5">
//               {data.topProducts.map((p: any) => (
//                 <tr key={p.product_id} className="hover:bg-white/[0.02] transition-colors group">
//                   <td className="px-6 py-4">
//                     <div className="flex flex-col">
//                       <span className="font-semibold text-white group-hover:text-accent transition-colors">
//                         {locale === "th" ? p.name_th : p.name_en}
//                       </span>
//                       {p.is_consignment && (
//                         <span className="text-[10px] text-orange-400 flex items-center gap-1 mt-0.5">
//                           <Wallet size={10} /> Consignment ({p.commission_pct}%)
//                         </span>
//                       )}
//                     </div>
//                   </td>
//                   <td className="px-6 py-4 text-center">
//                     <span className="text-sm font-medium text-text-base">{p.order_count}</span>
//                   </td>
//                   <td className="px-6 py-4 text-right">
//                     <span className="text-sm font-bold text-white">{fmtShort(p.total_revenue)}</span>
//                   </td>
//                   <td className="px-6 py-4 text-right">
//                     <span className="text-sm font-bold text-emerald-400">{fmtShort(p.net_revenue)}</span>
//                   </td>
//                   <td className="px-6 py-4 text-right text-text-muted text-xs">
//                     {fmt(p.avg_order)}
//                   </td>
//                 </tr>
//               ))}
//             </tbody>
//           </table>
//         </div>
//       </div>

//       <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
//          {/* Order Status Distribution */}
//          <div className="bg-bg-card border border-white/5 rounded-2xl p-6">
//             <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-6">{t("order_status_distribution")}</h3>
//             <div className="flex flex-col md:flex-row items-center justify-around gap-8">
//               <div className="relative w-48 h-48">
//                 <ResponsiveContainer width="100%" height="100%">
//                   <PieChart>
//                     <Pie data={data.ordersByStatus} dataKey="count" nameKey="status" innerRadius={60} outerRadius={80} paddingAngle={5}>
//                       {data.ordersByStatus.map((entry: any) => (
//                         <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || "#333"} stroke="none" />
//                       ))}
//                     </Pie>
//                   </PieChart>
//                 </ResponsiveContainer>
//                 <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
//                   <span className="text-2xl font-bold text-white">{data.totalStats.total_orders}</span>
//                   <span className="text-[10px] text-text-muted uppercase">Total</span>
//                 </div>
//               </div>
//               <div className="flex-1 space-y-3 w-full">
//                 {data.ordersByStatus.map((s: any) => (
//                   <div key={s.status} className="flex items-center justify-between p-3 rounded-xl bg-white/[0.02] border border-white/5">
//                     <div className="flex items-center gap-3">
//                       <div className="w-3 h-3 rounded-full" style={{ backgroundColor: STATUS_COLORS[s.status] }} />
//                       <span className="text-xs font-medium text-white capitalize">{s.status}</span>
//                     </div>
//                     <span className="text-xs font-bold text-white">{s.count}</span>
//                   </div>
//                 ))}
//               </div>
//             </div>
//          </div>

//          {/* Recent Orders List */}
//          <div className="bg-bg-card border border-white/5 rounded-2xl overflow-hidden">
//             <div className="px-6 py-5 border-b border-white/5 flex justify-between items-center">
//               <h3 className="text-sm font-bold text-white uppercase tracking-wider">{t("recent_orders")}</h3>
//               <a href="/admin/orders" className="text-xs text-accent hover:underline font-medium">View all orders</a>
//             </div>
//             <div className="p-2 space-y-1">
//               {data.recentOrders.slice(0, 6).map((o: any) => (
//                 <div key={o.id} className="flex items-center justify-between p-3 rounded-xl hover:bg-white/[0.02] transition-colors border border-transparent hover:border-white/5">
//                   <div className="flex items-center gap-3">
//                     <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-xs font-bold text-accent">
//                       {o.users?.username?.[0]?.toUpperCase() || '?'}
//                     </div>
//                     <div className="flex flex-col">
//                       <span className="text-xs font-bold text-white">{o.users?.username}</span>
//                       <span className="text-[10px] text-text-muted truncate max-w-[120px]">
//                         {locale === 'th' ? o.products?.name_th : o.products?.name_en}
//                       </span>
//                     </div>
//                   </div>
//                   <div className="text-right">
//                     <p className="text-xs font-bold text-white">{fmt(o.amount)}</p>
//                     <p className="text-[10px] text-text-muted">{o.created_at ? format(new Date(o.created_at), "HH:mm, dd MMM") : '—'}</p>
//                   </div>
//                 </div>
//               ))}
//             </div>
//          </div>
//       </div>
//     </div>
//   )
// }
