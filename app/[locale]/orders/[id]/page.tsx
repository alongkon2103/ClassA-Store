import { dateFnsLocale, variantLabel } from "@/lib/i18n/locale"
import { prisma } from "@/lib/prisma"
import { getFeatureFlags } from "@/lib/featureFlags"
import Navbar from "@/components/Navbar"
import Footer from "@/components/home/Footer"
import { format } from "date-fns"
import Image from "next/image"
import { Link, useRouter } from "@/i18n/routing"
import { setRequestLocale, getTranslations } from "next-intl/server"
import { getStoreDiscordInvite } from "@/lib/discordInvite"
import OrderStatusPoller from "@/components/orders/OrderStatusPoller"
import AssetThumbnailCard from "@/components/orders/AssetThumbnailCard"
import PayPalRetryBanner from "@/components/orders/PayPalRetryBanner"
import { getImageUrl } from "@/lib/getImageUrl"
import { requireUser } from "@/lib/requireUser"
import { parseBundleSnapshot } from "@/lib/bundles"
import { Download } from "lucide-react"
import { TIKKIES_DOWNLOAD_URL } from "@/lib/tikkiesDownload"

// Skip the static cache — admin feature toggles must reflect immediately.
export const dynamic = "force-dynamic"

// Store community Discord invite (same as the homepage / contact page).
const STORE_DISCORD_CODE = "vCuPy8H9ub"
const STORE_DISCORD_URL = `https://discord.gg/${STORE_DISCORD_CODE}`

export default async function OrderPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string, locale: string }>
    searchParams: Promise<{ paypal?: string; status?: string }>
}) {
    const { id, locale } = await params
    const { userId } = await requireUser(locale)
    const { paypal: paypalStatus } = await searchParams
    setRequestLocale(locale)
    const t = await getTranslations("Orders")
    const tLive = await getTranslations("LiveGen")
    const featureFlags = await getFeatureFlags()
    // Live Discord server name + member counts (cached 1h; null on failure).
    const discord = await getStoreDiscordInvite(STORE_DISCORD_CODE)

    const order = await prisma.orders.findUnique({
        where: { id, user_id: userId },
        include: {
            bundle_children: { select: { id: true, product_id: true, status: true } },
            game_keys: true,
            product_variants: true,
            products: {
                include: {
                    product_functions: { orderBy: { sort_order: "asc" } },
                    product_images: { orderBy: { sort_order: "asc" }, take: 1 },
                    product_gifts: { orderBy: { sort_order: "asc" } },
                    product_presets: { orderBy: { sort_order: "asc" } },

                },
            },
        },
    })

    if (!order) {
        return (
            <div className="min-h-screen bg-bg-base">
                <Navbar />
                <div className="flex flex-col items-center justify-center py-20 px-6">
                    <div className="text-[64px] mb-4">🔍</div>
                    <h1 className="text-2xl font-bold text-text-base mb-2">{t("order_not_found")}</h1>
                    <p className="text-text-muted mb-8 text-center">{t("order_not_found_desc")}</p>
                    <Link href="/orders" className="bg-accent hover:opacity-90 text-white px-6 py-3 rounded-xl font-semibold transition">
                        {t("back_to_orders")}
                    </Link>
                </div>
                <Footer />
            </div>
        )
    }

    const mainImage = order.products.product_images[0]?.url || "/next.svg"
    const isDesktopProduct = order.products.type === "desktop_program"
    const bundle = order.products.type === "bundle" && order.bundle_snapshot ? parseBundleSnapshot(order.bundle_snapshot) : null
    // AC Points ที่ออเดอร์นี้ได้รับ (ถ้ามี) — โชว์ในการ์ดสรุปด้านขวา
    const pointsRow = order.user_id
        ? await prisma.point_ledger.findFirst({ where: { order_id: order.id, type: "earn_purchase" }, select: { delta: true } })
        : null

    return (
        <div className="min-h-screen bg-bg-base selection:bg-accent/30 selection:text-accent-light">
            <Navbar />
            <OrderStatusPoller orderId={order.id} currentStatus={order.status} hasKey={!!order.game_keys} />

            <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 md:py-12">
                {paypalStatus && order.status === "pending" && order.payment_method === "paypal" && (
                    <PayPalRetryBanner
                        orderId={order.id}
                        status={paypalStatus}
                        locale={locale}
                    />
                )}
                {/* Header Section */}
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8 md:mb-10">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <span className="text-[10px] md:text-[12px] font-bold uppercase tracking-[0.2em] text-accent-light bg-accent/10 px-3 py-1 rounded-full border border-accent/20">
                                {t("order_successful")}
                            </span>
                            <span className="text-text-muted text-[12px]">
                                {order.created_at ? format(new Date(order.created_at), "dd MMM yy", { locale: dateFnsLocale(locale) }) : "—"}
                            </span>
                        </div>
                        <h1 className="text-2xl md:text-4xl font-display font-bold text-text-base leading-tight">
                            {t("order_log")}
                        </h1>
                    </div>
                    <div className="md:text-right self-start md:self-auto">
                        <p className="text-text-muted text-[10px] md:text-[11px] uppercase tracking-wider mb-1">{t("transaction_id")}</p>
                        <p className="font-mono text-[12px] text-text-muted/80 bg-bg-card px-3 py-1.5 rounded-lg border border-accent/10 break-all">
                            {order.id}
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8">
                    {/* Main Content (Left) */}
                    <div className="lg:col-span-8 space-y-6 md:space-y-8">
                        {bundle && (
                            <section className="rounded-2xl border border-accent/20 bg-bg-card p-5 md:p-6">
                                <h2 className="text-xl font-bold mb-2">{locale === "th" ? "เกมทั้งหมดในชุดของคุณ" : "Your collection of games"}</h2>
                                <p className="text-sm text-text-muted mb-5">{locale === "th" ? "ชำระครั้งเดียว รับสิทธิ์ทุกเกมตามแพ็กเกจที่เลือก เปิดใช้งานผ่านบัญชีเดียวกันใน Tikkies" : "One purchase unlocks every included game for your chosen package. Use the same account in Tikkies."}</p>
                                <div className="space-y-2">
                                    {bundle.items.map(game => {
                                        const child = order.bundle_children.find(row => row.product_id === game.productId)
                                        return <div key={game.productId} className="flex items-center justify-between gap-3 rounded-xl bg-bg-base p-3">
                                            <span className="font-medium text-sm">{locale === "th" ? game.nameTh : game.nameEn}</span>
                                            {child && child.status === "paid" ? <Link href={`/orders/${child.id}`} className="text-sm text-accent-light">{locale === "th" ? "เปิดเกม →" : "Open game →"}</Link> : <span className="text-xs text-text-muted">{locale === "th" ? "รอยืนยันสิทธิ์" : "Awaiting access"}</span>}
                                        </div>
                                    })}
                                </div>
                            </section>
                        )}
                        <div className="relative group">
                            <div className="absolute -inset-0.5 bg-gradient-to-r from-accent to-accent-light opacity-10 rounded-2xl md:rounded-3xl blur transition duration-1000"></div>

                            <div className="relative bg-bg-card border border-accent/10 rounded-2xl md:rounded-3xl p-5 md:p-8 overflow-hidden">
                                <h2 className="text-lg font-bold text-text-base mb-6 flex items-center gap-2">
                                    {/* Product cover thumbnail in place of the generic icon —
                                        gives the section a visual anchor tied to the actual
                                        product. Falls back to the icon when no image exists. */}
                                    <span className="w-8 h-8 md:w-10 md:h-10 rounded-lg bg-accent/20 overflow-hidden flex items-center justify-center text-accent-light shrink-0">
                                        {order.products.product_images[0]?.url ? (
                                            <img
                                                src={getImageUrl(order.products.product_images[0].url)}
                                                alt=""
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <ExternalIcon size={20} />
                                        )}
                                    </span>

                                    {t("access_info")}
                                </h2>

                                {order.status === "paid" || order.status === "Admin Buy"   ? (
                                    <div className="space-y-5">
                                        <div className="bg-bg-base/50 border border-accent/10 rounded-xl md:rounded-2xl p-5 md:p-6">
                                            <p className="text-[16px] md:text-[18px] font-semibold text-text-base mb-2">
                                                {bundle || isDesktopProduct ? t("purchase_completed") : t("whitelist_purchase_completed")}
                                            </p>

                                            <p className="text-[13px] text-text-muted leading-relaxed">
                                                {bundle ? (locale === "th" ? "สิทธิ์ของเกมในชุดแสดงอยู่ด้านบน" : "Your included game access is listed above.") : isDesktopProduct ? t("desktop_access_desc") : t("whitelist_access_desc")}
                                            </p>
                                        </div>

                                        {bundle?.tikkiesMembership && (
                                            <div className="space-y-3">
                                                <a
                                                    href={TIKKIES_DOWNLOAD_URL}
                                                    className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-light text-white font-semibold text-[14px] py-3 px-4 rounded-xl transition"
                                                    data-testid="membership-program-download"
                                                >
                                                    <Download size={18} aria-hidden="true" className="shrink-0" />
                                                    {locale === "th" ? "ดาวน์โหลด Tikkies สำหรับ Windows" : "Download Tikkies for Windows"}
                                                </a>
                                                <p className="text-[13px] text-text-muted leading-relaxed">
                                                    {locale === "th" ? "ติดตั้งโปรแกรม แล้วเข้าสู่ระบบด้วยบัญชีเดียวกับที่สมัครสมาชิก เพื่อใช้สิทธิ์เกมและฟังก์ชันสมาชิกของคุณ" : "Install the app, then sign in with the same account you used for your membership to access your games and member features."}
                                                </p>
                                            </div>
                                        )}

                                        {isDesktopProduct && order.products.download_url && (
                                            <a
                                                href={order.products.download_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-light text-white font-semibold text-[14px] py-3 rounded-xl transition"
                                            >
                                                <ExternalIcon size={16} />
                                                {t("download_installer")}
                                            </a>
                                        )}

                                        {!isDesktopProduct && order.products.info_page_url && (
                                            <a
                                                href={
                                                    order.products.info_page_url.startsWith("http")
                                                        ? order.products.info_page_url
                                                        : `https://${order.products.info_page_url}`
                                                }
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-light text-white font-semibold text-[14px] py-3 rounded-xl transition"
                                            >
                                                <ExternalIcon size={16} />
                                                {t("map_information")}
                                            </a>
                                        )}
                                    </div>
                                ) : (
                                    <div className="py-10 text-center">
                                        <div className="animate-spin w-8 h-8 border-2 border-accent border-t-transparent rounded-full mx-auto mb-4"></div>

                                        <p className="text-text-muted text-[14px]">
                                            {t("waiting_payment")}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Discord community — recommend joining the store server */}
                        <a
                            href={STORE_DISCORD_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block rounded-2xl md:rounded-3xl border border-accent/10 bg-bg-card hover:border-accent/25 transition-colors p-5 md:p-6"
                        >
                            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                                <span className="w-12 h-12 rounded-xl bg-[#5865F2] flex items-center justify-center shrink-0 text-white">
                                    <DiscordIcon size={26} />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-[15px] md:text-[16px] font-bold text-text-base truncate">{discord?.name || t("discord_title")}</p>
                                    {discord ? (
                                        <p className="text-[12px] md:text-[13px] text-text-muted mt-0.5 flex items-center gap-1.5">
                                            <span className="w-1.5 h-1.5 rounded-full bg-green-400 inline-block shrink-0" />
                                            {t("discord_members", { online: discord.online.toLocaleString(), members: discord.members.toLocaleString() })}
                                        </p>
                                    ) : (
                                        <p className="text-[12px] md:text-[13px] text-text-muted leading-relaxed mt-0.5">{t("discord_desc")}</p>
                                    )}
                                </div>
                                <span className="flex items-center justify-center gap-1.5 shrink-0 bg-[#5865F2]/15 text-[#8b9dff] hover:bg-[#5865F2]/25 text-[13px] font-semibold px-4 py-2.5 rounded-xl transition-colors">
                                    {t("discord_button")}
                                    <ChevronRightIcon size={15} />
                                </span>
                            </div>
                        </a>

                        {featureFlags.livegen_enabled && (order.status === "paid" || order.status === "Admin Buy") && order.products.product_functions.length > 0 && (
                            <Link
                                href={`/orders/${order.id}/livegen`}
                                className="w-full flex items-center justify-between gap-3 bg-bg-card hover:bg-accent/10 border border-accent/10 hover:border-accent/30 text-text-base px-4 py-3.5 rounded-2xl transition group"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 bg-accent/15 group-hover:bg-accent/25 rounded-lg flex items-center justify-center transition-colors">
                                        <ImageIcon size={16} />
                                    </div>
                                    <div className="text-left">
                                        <p className="text-[13px] font-semibold text-text-base">{tLive("open_livegen")}</p>
                                        <p className="text-[11px] text-text-muted">{tLive("open_livegen_sub")}</p>
                                    </div>
                                </div>
                                <ChevronRightIcon size={16} className="text-text-muted group-hover:text-accent-light transition" />
                            </Link>
                        )}

                        {/* <div className="bg-bg-card border border-accent/10 rounded-2xl overflow-hidden">
                            <Link
                                href={`/orders/${order.id}/settings`}
                                className="w-full flex items-center justify-between gap-3 bg-bg-base/30 hover:bg-accent/10 border border-accent/10 hover:border-accent/20 text-text-base px-4 py-3.5 rounded-xl transition group"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 bg-accent/10 group-hover:bg-accent/20 rounded-lg flex items-center justify-center transition-colors">
                                        <SettingsIcon size={16} className="text-accent-light" />
                                    </div>
                                    <div className="text-left">
                                        <p className="text-[13px] font-semibold text-text-base">{t("game_settings_title")}</p>
                                        <p className="text-[11px] text-text-muted">{t("game_settings_subtitle")}</p>
                                    </div>
                                </div>
                                <ChevronRightIcon size={16} className="text-text-muted group-hover:text-accent-light transition" />
                            </Link>
                        </div> */}
                        {(order.status === "paid" || order.status === "Admin Buy" ) && (order.products.product_gifts.length > 0 || order.products.product_presets.length > 0) && (
                            <div className="bg-bg-card border border-accent/10 rounded-2xl md:rounded-3xl p-5 md:p-8">
                                <h2 className="text-lg font-bold text-text-base mb-6 md:mb-8 flex items-center gap-2">
                                    <span className="w-8 h-8 rounded-lg bg-violet-500/20 flex items-center justify-center text-violet-400 text-[14px]">
                                        <DownloadIcon />
                                    </span>
                                    {t("digital_assets")}
                                </h2>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {/* Image assets show thumbnail directly + a small
                                        download button — no separate View, click the
                                        thumbnail to open full size in a new tab. */}
                                    {order.products.product_gifts.map((gift) => {
                                        const assetUrl = gift.url.startsWith("http")
                                            ? gift.url
                                            : gift.url.startsWith("/")
                                                ? gift.url
                                                : `/uploads/${gift.url}`
                                        return (
                                            <AssetThumbnailCard
                                                key={gift.id}
                                                assetUrl={assetUrl}
                                                filename={gift.filename || t("media_asset")}
                                                downloadLabel={t("download")}
                                            />
                                        )
                                    })}

                                    {/* Presets */}
                                    {order.products.product_presets.map((preset) => {
                                        const assetUrl = preset.url.startsWith("http") ? preset.url : preset.url.startsWith("/") ? preset.url : `/${preset.url}`
                                        return (
                                            <div key={preset.id} className="flex flex-col bg-bg-base/30 border border-accent/10 rounded-xl p-4 transition-colors hover:border-blue-500/30">
                                                <div className="flex items-center gap-4 mb-4">
                                                    <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center text-[18px]">
                                                        <PresetIcon />
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-[13px] font-bold text-text-base truncate">{preset.filename || "Config"}</p>
                                                        <p className="text-[10px] text-text-muted uppercase tracking-wider">{t("config_preset")}</p>
                                                    </div>
                                                </div>
                                                <a href={assetUrl} download={preset.filename || "preset"} className="mt-auto w-full py-2 bg-accent hover:bg-accent-light text-white text-[12px] font-semibold rounded-lg text-center transition flex items-center justify-center gap-2">
                                                    <DownloadIcon size={14} />
                                                    {t("download")}
                                                </a>
                                            </div>
                                        )
                                    })}

                                </div>
                            </div>
                        )}

                    </div>

                    {/* Sidebar (Right) */}
                    <div className="lg:col-span-4 space-y-4 md:space-y-6">
                        <div className="bg-bg-card border border-accent/10 rounded-2xl md:rounded-3xl overflow-hidden shadow-2xl">
                            <div className="relative aspect-[21/9] lg:aspect-video">
                                <Image src={getImageUrl(mainImage)} alt={locale === 'th' ? order.products.name_th : order.products.name_en} fill className="object-cover" />
                                <div className="absolute inset-0 bg-gradient-to-t from-bg-card via-transparent to-transparent"></div>
                            </div>
                            <div className="p-5 md:p-6">
                                <h3 className="text-[16px] md:text-[18px] font-bold text-text-base mb-1">
                                    {locale === 'th' ? order.products.name_th : order.products.name_en}
                                </h3>
                                <p className="text-accent-light text-[13px] font-medium mb-4">
                                    {variantLabel(order.product_variants, locale) || t("standard_version")}
                                </p>

                                <div className="space-y-3 pt-4 border-t border-accent/10">
                                    <div className="flex justify-between text-[12px]">
                                        <span className="text-text-muted">{t("paid_amount")}</span>
                                        <span className="text-text-base font-bold text-[15px]">
                                            ฿{Number(order.amount).toLocaleString()}
                                        </span>
                                    </div>
                                    {pointsRow && (
                                        <div className="flex justify-between items-start text-[12px]">
                                            <span className="text-text-muted">
                                                {t("points_earned_label")}
                                                <span className="block text-[10px] text-text-dim">{t("points_note")}</span>
                                            </span>
                                            <span className="text-gold font-bold">+{pointsRow.delta.toLocaleString()}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <Link href="/orders" className="flex items-center justify-center gap-2 w-full py-3 border border-accent/10 text-text-muted hover:text-text-base text-[12px] font-medium rounded-xl transition">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></svg>
                            {t("back_to_inventory")}
                        </Link>
                    </div>
                </div>
            </main>

            <Footer />
        </div>
    )
}


function DiscordIcon({ size = 20 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
            <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z" />
        </svg>
    )
}

function ExternalIcon({ size = 20 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
            <polyline points="15 3 21 3 21 9" />
            <line x1="10" y1="14" x2="21" y2="3" />
        </svg>
    )
}

function EyeIcon({ size = 20 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
        </svg>
    )
}

function CloseIcon({ size = 20 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
        </svg>
    )
}

function KeyIcon({ size = 20 }: { size?: number }) {
    return (
        <svg
            width={size}
            height={size}
            className="w-4 h-4 md:w-6 md:h-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
        </svg>
    )
}

function KeyIconDesktop({ mdSize = 24 }: { mdSize?: number }) {
    return (
        <svg
            className="hidden md:block" width={mdSize} height={mdSize} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        >
            <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
        </svg>
    )
}

function ImageIcon({ size = 20 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" />
        </svg>
    )
}

function PresetIcon({ size = 20 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.1a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" />
        </svg>
    )
}

function DownloadIcon({ size = 20, className = "" }: { size?: number, className?: string }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
        </svg>
    )
}
function ChevronRightIcon({ size = 20, className = "" }: { size?: number; className?: string }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
            <polyline points="9 18 15 12 9 6" />
        </svg>
    )
}

function SettingsIcon({ size = 20, className = "" }: { size?: number; className?: string }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.1a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
            <circle cx="12" cy="12" r="3" />
        </svg>
    )
}
