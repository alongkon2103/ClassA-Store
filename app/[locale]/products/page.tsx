import { Suspense } from "react"
import ProductsClient from "./ProductsClient"
import { prisma } from "@/lib/prisma"
import { getThbToUsdRate } from "@/lib/paypal"
import { withLiveMinimums, planAvailable, toPlanRows } from "@/lib/maki"
import { categorySelect, visibleCategory } from "@/lib/gameCategories"
import { setRequestLocale } from "next-intl/server";
import { readStoreMembership } from "@/lib/storeMembership"
import { bundlePackagePrice } from "@/lib/bundleCatalog"
import { isMonthlyGameVariant, membershipBasePriceThb } from "@/lib/membershipPricing"

// ISR cache the catalog page for 60s. Stock counts may be slightly stale, but
// per-variant stock is re-checked on the ProductModal/checkout step.
export const revalidate = 60

export default async function Page({
    params
}: {
    params: Promise<{ locale: string }>;
}) {
    const { locale } = await params;
    setRequestLocale(locale);

    const products = await prisma.products.findMany({
        where: { is_active: true, type: { not: "bundle" } },
        include: {
            category: categorySelect,
            product_images: true,
            product_variants: {
                where: { is_active: true },
                orderBy: { sort_order: "asc" },
                include: {
                    _count: {
                        select: {
                            game_keys: { where: { status: "available" } },
                        },
                    },
                },
            },
        },
        orderBy: [
            { is_featured: "desc" }, // This comes first
            { created_at: "desc" },  // Then sort by time
        ],
    })

    // Our THB→USD rate (same cached rate the modal/checkout use) so the card can
    // show "฿850 / $X". Partner games carry their OWN rate instead (see below).
    const ourRate = await getThbToUsdRate()
    const membership = await readStoreMembership()
    const membershipGameIds = new Set(membership?.games.map(game => game.id) ?? [])

    // คะแนนรีวิวจริงต่อสินค้า (เฉลี่ย + จำนวน) สำหรับดาวบนการ์ด
    const ratingRows = await prisma.product_reviews.groupBy({
        by: ["product_id"], _avg: { rating: true }, _count: { _all: true },
    })
    const ratings = new Map(ratingRows.map((r) => [r.product_id, { avg: r._avg.rating ?? 0, count: r._count._all }]))

    // Strikethrough preview prices are computed CLIENT-side (per shopper, via
    // useAutoDiscounts) so each user sees the best code THEY can still use —
    // the server render is shared/ISR-cached and can't be personalised.
    const safeProducts = products.map((p) => {
      const variants = p.product_variants.filter(v => !(membershipGameIds.has(p.id) && isMonthlyGameVariant(v)))
      const membershipOnly = membershipGameIds.has(p.id) && !variants.some(v => v.variant_type !== 'premium')
      return {
        ...p,
        price: membershipOnly && membership ? membershipBasePriceThb(bundlePackagePrice(membership,membership.product_variants[0]),membership,membership.product_variants[0],locale,ourRate) : Number(p.price),
        membership_only: membershipOnly,
        has_membership: membershipGameIds.has(p.id),
        usd_rate: ourRate,
        commission_pct: Number(p.commission_pct ?? 0),
        is_partner: false,
        category: visibleCategory(p.category),
        rating_avg: ratings.get(p.id)?.avg ?? null,
        rating_count: ratings.get(p.id)?.count ?? 0,

        product_variants: variants.map((v) => ({
            ...v,
            price: Number(v.price),
            premium_addon_price: Number(v.premium_addon_price ?? 0),
            discount_pct: Number(v.discount_pct ?? 0),
            stock: v._count.game_keys, // stock per variant
            usd_rate: ourRate, // THB × usd_rate = USD (rate fixed; THB may change with auto-discount)
        })),
      }
    })

    // Partner games (external, synced from a partner's affiliate API). Shown in
    // the SAME grid but they open a separate modal and the buy button links out
    // to the partner site. Only visible rows from active partners.
    const partnerRowsRaw = await prisma.partner_products.findMany({
        where: { is_visible: true, coming_soon: false, partner: { is_active: true } },
        include: { partner: { select: { display_name: true, integration: true } }, category: categorySelect },
        orderBy: { sort_order: "asc" },
    })
    // เกม Maki: ทับขั้นต่ำด้วยค่าสด แล้วโชว์เฉพาะที่มีแพลนขายได้ (ราคาแอดมิน ≥ ขั้นต่ำ)
    const makiRows = await withLiveMinimums(partnerRowsRaw.filter((r) => r.partner.integration === "maki_api"))
    const partnerRows = [
        ...partnerRowsRaw.filter((r) => r.partner.integration !== "maki_api"),
        ...makiRows.filter((r) => r.plans.some(planAvailable)),
    ]
    // ดาวรีวิวของเกม Maki (มีระบบรีวิวเหมือนเกมเราแล้ว)
    const makiRatingRows = makiRows.length
        ? await prisma.product_reviews.groupBy({ by: ["partner_product_id"], where: { partner_product_id: { in: makiRows.map((r) => r.id) } }, _avg: { rating: true }, _count: { _all: true } })
        : []
    const makiRatings = new Map(makiRatingRows.map((r) => [r.partner_product_id as string, { avg: r._avg.rating ?? 0, count: r._count._all }]))
    const partnerItems = partnerRows.map((pp) => pp.partner.integration === "maki_api" ? normalizeMaki(pp, ourRate, makiRatings.get(pp.id)) : normalizePartner(pp, ourRate))

    // Unified storefront order. Items the admin placed (display_order != null)
    // come first in that order — real and partner games freely interleaved.
    // Everything else falls to the end in a sensible default: our featured
    // products, then the rest of our catalog (newest first), then partner games.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const all: any[] = [...safeProducts, ...partnerItems]
    const ordered = all
      .filter((x) => x.display_order != null)
      .sort((a, b) => (a.display_order as number) - (b.display_order as number))
    const unordered = all
      .filter((x) => x.display_order == null)
      .sort((a, b) => {
        // our products before partner games
        if (!!a.is_partner !== !!b.is_partner) return a.is_partner ? 1 : -1
        if (!a.is_partner) {
          // featured first, then newest
          if (!!a.is_featured !== !!b.is_featured) return a.is_featured ? -1 : 1
          return new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime()
        }
        return (a.sort_order ?? 0) - (b.sort_order ?? 0)
      })
    const merged = [...ordered, ...unordered]

    // Suspense is required because ProductsClient reads useSearchParams() for
    // the ?slug=… deep link. Without it, prerendering (ISR) bails with an
    // unhandled CSR-bailout error.
    return (
        <Suspense fallback={null}>
            <ProductsClient initialProducts={merged} />
        </Suspense>
    )
}

// Turn a partner_products row into the card/modal shape used by the grid. Plans
// map to "variants" (list price + final price) so the existing strikethrough
// rendering just works; `is_partner` + `partner` carry everything the modal needs.
type PartnerPlan = {
    label_th?: string; label_en?: string; duration_days?: number | null; is_lifetime?: boolean
    list_price_thb?: number; list_price_usd?: number; discount_thb?: number
    price_thb?: number; price_usd?: number
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizePartner(pp: any, fallbackRate: number) {
    const plans: PartnerPlan[] = Array.isArray(pp.plans) ? pp.plans : []
    const images: string[] = Array.isArray(pp.images) ? pp.images : []
    // Each partner plan carries its own USD rate = list_usd / list_thb (the same
    // ratio the partner's checkout uses), so our card shows what they'll pay there.
    const planRate = (pl: PartnerPlan) =>
        pl.list_price_usd && pl.list_price_thb ? pl.list_price_usd / pl.list_price_thb
            : pl.price_usd && pl.price_thb ? pl.price_usd / pl.price_thb
                : fallbackRate
    return {
        id: `partner:${pp.id}`,
        slug: pp.external_slug,
        name_th: pp.name_th,
        name_en: pp.name_en,
        description_th: pp.description_html_th ?? pp.short_desc_th ?? null,
        description_en: pp.description_html_en ?? pp.short_desc_en ?? null,
        price: Number(pp.price_from_thb ?? 0),
        commission_pct: Number(pp.commission_pct ?? 0),
        is_featured: false,
        isLower: false,
        is_partner: true,
        rating_avg: null, // เกม partner ไม่มีรีวิวในระบบเรา
        rating_count: 0,
        display_order: pp.display_order ?? null,
        sort_order: pp.sort_order ?? 0,
        partner_name: pp.partner?.display_name ?? "Partner",
        show_partner_badge: pp.show_partner_badge !== false,
        category: visibleCategory(pp.category),
        product_images: pp.thumbnail_url ? [{ url: pp.thumbnail_url }] : images.slice(0, 1).map((url) => ({ url })),
        preview_video_url: pp.preview_video_url ?? null,
        // Card display: full (list) price with the final price as the "deal".
        product_variants: plans.map((pl, idx) => ({
            id: `${pp.id}-plan-${idx}`,
            label_th: pl.label_th ?? pl.label_en ?? "",
            label_en: pl.label_en ?? pl.label_th ?? "",
            price: Number(pl.list_price_thb ?? pl.price_thb ?? 0),
            discounted_price: Number(pl.price_thb ?? pl.list_price_thb ?? 0),
            is_active: true,
            variant_type: "normal",
            usd_rate: planRate(pl),
        })),
        // Everything the PartnerModal renders.
        partner: {
            name_th: pp.name_th,
            name_en: pp.name_en,
            description_html_th: pp.description_html_th,
            description_html_en: pp.description_html_en,
            badge: pp.badge,
            ref_url: pp.ref_url,
            game_link_url: pp.game_link_url,
            price_from_thb: Number(pp.price_from_thb ?? 0),
            price_from_usd: Number(pp.price_from_usd ?? 0),
            images,
            videos: Array.isArray(pp.videos) ? pp.videos : [],
            plans,
        },
    }
}

// เกม Maki: ขายในเว็บเรา (ไม่มี modal ลิงก์ออก) → การ์ดชี้ไปหน้าสินค้า /products/<slug>
// แพลน = ราคาที่แอดมินตั้ง (ไม่มีส่วนลด) · USD ใช้เรทเรา
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeMaki(pp: any, ourRate: number, rating?: { avg: number; count: number }) {
    const plans = toPlanRows(pp.plans).filter(planAvailable)
    const images: string[] = Array.isArray(pp.images) ? pp.images : []
    const from = plans.length ? Math.min(...plans.map((p) => p.sell_price_thb as number)) : 0
    return {
        id: `partner:${pp.id}`,
        slug: pp.external_slug,
        name_th: pp.name_th,
        name_en: pp.name_en,
        description_th: pp.description_html_th ?? null,
        description_en: pp.description_html_en ?? null,
        price: from,
        commission_pct: 0,
        is_featured: false,
        isLower: false,
        is_partner: true,
        partner_integration: "maki_api",
        partner_href: `/products/${pp.external_slug}`,
        display_order: pp.display_order ?? null,
        sort_order: pp.sort_order ?? 0,
        partner_name: pp.partner?.display_name ?? "Partner",
        show_partner_badge: pp.show_partner_badge !== false,
        category: visibleCategory(pp.category),
        product_images: (pp.thumbnail_url ? [{ url: pp.thumbnail_url }] : images.slice(0, 1).map((url) => ({ url }))),
        preview_video_url: pp.preview_video_url ?? null,
        rating_avg: rating ? rating.avg : null,
        rating_count: rating?.count ?? 0,
        product_variants: plans.map((pl) => ({
            id: `${pp.id}-${pl.key}`,
            label_th: pl.label_th,
            label_en: pl.label_en,
            price: Number(pl.sell_price_thb),
            discounted_price: Number(pl.sell_price_thb),
            min_price: Number(pl.min_price_thb), // ส่วนลดจากโค้ดต้องไม่ทำให้ต่ำกว่านี้
            is_active: true,
            variant_type: "normal",
            usd_rate: ourRate,
        })),
    }
}
