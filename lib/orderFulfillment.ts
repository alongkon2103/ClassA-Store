// Shared post-payment fulfillment for both Stripe and PayPal.
// Runs once an order has been confirmed paid by either provider:
//   1) Flip the order to status=paid, whitelist_status=whitelisted, set expires_at
//   2) Upsert the user_whitelist_access row for this product+ign
//   3) Increment the variant's discount_used counter when applicable
//   4) Try to assign the matching Discord role (best-effort, never throws)
//
// Idempotent: if status is already "paid" we no-op so retries are safe.

import { resolveTikkiesBinding } from "@/lib/integrations/tikkiesRoblox"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { awardPointsForOrder } from "@/lib/points"
import { prepareAffiliateEarning } from "@/lib/affiliateEarnings"
import { notify } from "@/lib/notifications"
import { fulfillPaidBundleOrder } from "@/lib/paidBundleOrder"
import { desktopPurchaseExpiry } from "@/lib/desktopOrderAccess"

const PERMANENT_EXPIRES_AT = new Date("9999-12-31T00:00:00.000Z")

function computeExpiresAt(variant: { duration_type?: string | null; duration_days?: number | null } | null | undefined): Date {
  if (!variant?.duration_type || variant.duration_type === "permanent") {
    return PERMANENT_EXPIRES_AT
  }
  if (variant.duration_type === "days" && variant.duration_days) {
    return new Date(Date.now() + variant.duration_days * 24 * 60 * 60 * 1000)
  }
  return PERMANENT_EXPIRES_AT
}

export async function fulfillPaidOrder(orderId: string, opts?: { isPremium?: boolean }): Promise<"ok" | "already_paid" | "missing"> {
  const order = await prisma.orders.findUnique({
    where: { id: orderId },
    include: {
      products: true,
      product_variants: true,
      users: { include: { accounts: true } },
    },
  })

  if (!order) return "missing"
  // Bundle children are granted only by their parent's atomic transaction.
  if (order.bundle_parent_id) return "already_paid"
  if (order.products.type === "bundle") return fulfillPaidBundleOrder(orderId)
  if (["paid", "refunded", "revoked", "cancelled", "disputed"].includes(order.status)) return "already_paid"

  const robloxBinding = order.products.type === "roblox_whitelist" ? await resolveTikkiesBinding(order.whitelisted_username, order) : {}

  const isPremium = opts?.isPremium ?? !!order.is_premium_order
  const isDesktop = order.products.type === "desktop_program"
  // Desktop programs: a days package extends the buyer's current access instead of overwriting it.
  const expiresAt = isDesktop && order.user_id
    ? await desktopPurchaseExpiry(prisma, order.user_id, order.product_id, order.product_variants)
    : computeExpiresAt(order.product_variants)

  const shouldIncrementDiscount = !!(
    order.variant_id &&
    order.products.has_limited_discount &&
    order.product_variants &&
    Number(order.product_variants.discount_pct) > 0 &&
    (order.product_variants.discount_used ?? 0) < (order.product_variants.discount_limit ?? 0)
  )

  // Affiliate commission (frozen). Computed here (reads only) and added to the
  // paid transaction so a paid order and its earning are always atomic. null
  // for non-affiliate codes, self-purchases, trials, and 0-commission codes.
  const earning = await prepareAffiliateEarning(order)

  // Entitlement write branches on product type:
  //   roblox_whitelist → user_whitelist_access keyed by ign (unchanged)
  //   desktop_program  → user_program_access for the buyer (needs a user_id)
  const entitlementOps: Prisma.PrismaPromise<unknown>[] =
    isDesktop
      ? (order.user_id
          ? [prisma.user_program_access.upsert({
              where: { user_id_product_id: { user_id: order.user_id, product_id: order.product_id } },
              create: { user_id: order.user_id, product_id: order.product_id, expires_at: expiresAt, status: "ACTIVE" },
              update: { expires_at: expiresAt, status: "ACTIVE", updated_at: new Date() },
            })]
          : [])
      : [prisma.user_whitelist_access.upsert({
          where: { ign_product_id: { ign: order.whitelisted_username || "unknown", product_id: order.product_id } },
          create: { ign: order.whitelisted_username || "unknown", product_id: order.product_id, is_premium: isPremium, expires_at: expiresAt },
          update: { product_id: order.product_id, is_premium: isPremium, expires_at: expiresAt, updated_at: new Date() },
        })]

  const ops: Prisma.PrismaPromise<unknown>[] = [
    prisma.orders.update({
      where: { id: orderId, status: { notIn: ["paid", "refunded", "revoked", "cancelled", "disputed"] } },
      data: {
        ...robloxBinding,
        status: "paid",
        paid_at: new Date(),
        expires_at: expiresAt,
        whitelist_status: "whitelisted",
        is_premium_order: isPremium,
      },
    }),
    ...entitlementOps,
    ...(shouldIncrementDiscount
      ? [prisma.product_variants.update({ where: { id: order.variant_id! }, data: { discount_used: { increment: 1 } } })]
      : []),
    ...(earning ? [prisma.affiliate_earnings.create({ data: earning })] : []),
  ]
  await prisma.$transaction(ops)

  // AC Points: ให้แต้มหลัง commit (best-effort, ทำซ้ำได้ไม่ให้ซ้ำ) — ต้องมีคู่กับ webhook Stripe เสมอ
  await awardPointsForOrder(orderId)

  // Notify the affiliate of the new commission (best-effort, after commit).
  if (earning) {
    await notify({
      userId: earning.affiliate_user_id,
      type: "commission_earned",
      data: { amount: Number(earning.commission_amount) },
      link: "/affiliate",
    })
  }

  // Best-effort Discord role assignment — never block fulfillment on bot failures.
  if (order.users) {
    const discordAccount = order.users.accounts.find((a) => a.provider === "discord")
    const discordUserId = discordAccount?.provider_account_id
    const roleId = order.products.discord_role_id
    const guildId = order.products.discord_guild_id
    if (discordUserId && roleId) {
      try {
        const r = await fetch("http://localhost:3700/assignrole", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": process.env.API_ASSIGN_ROLE_KEY!,
          },
          body: JSON.stringify({ userId: discordUserId, roleId, guildId }),
        })
        if (!r.ok) console.error("Bot API returned error status:", r.status)
      } catch (e) {
        console.error("Could not connect to Discord Bot API:", e)
      }
    }
  }

  return "ok"
}
